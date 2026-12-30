import { describe, it, expect } from "vitest"
import { readFileSync, readdirSync } from "node:fs"
import { join, relative, sep } from "node:path"
import ts from "typescript"

// FR-019 / SC-005: complete data isolation between companies.
//
// withTenantIsolation resolves the caller's active tenant but does NOT scope
// queries — every handler must add `tenantId` to its own Mongoose calls. That
// makes omission silent: a new route that forgets the filter returns another
// company's data and no existing test notices. This was recorded as finding U1
// in docs/superpowers/archive/specs/002-serviceflow-mvp/research.md and left uncovered.
//
// This guard walks the route files and fails when a tenant-scoped model is
// queried without a tenantId in scope. It is deliberately structural rather
// than behavioural: it holds for routes nobody has written yet.

const API_ROOT = join(process.cwd(), "src", "app", "api")

// Collections that carry tenant data. Tenant, User and Subscription are absent
// on purpose — they are the cross-tenant registry itself.
const TENANT_SCOPED_MODELS = new Set([
  "ServiceFact",
  "Client",
  "Location",
  "Service",
  "Provider",
  "ClientServicePrice",
  "ProviderServiceRate",
  "FinancialAccount",
  "Category",
  "AuditLog",
  "EmailLog",
])

// First argument is a filter or a document; either way it must mention tenantId.
const SCOPED_METHODS = new Set([
  "find",
  "findOne",
  "findOneAndUpdate",
  "findOneAndDelete",
  "findOneAndReplace",
  "updateOne",
  "updateMany",
  "deleteOne",
  "deleteMany",
  "countDocuments",
  "distinct",
  "create",
  "insertMany",
  "aggregate",
])

// These address a document by _id alone. On a tenant-scoped collection that is
// unscoped by construction — an id from another company resolves happily.
const ID_ONLY_METHODS = new Set(["findById", "findByIdAndUpdate", "findByIdAndDelete", "findByIdAndRemove"])

// Route trees that are cross-tenant by design.
const UNSCOPED_ROUTES = [
  join("api", "superadmin"), // FR-020: operates across all companies
  join("api", "auth"), // pre-workspace: sign-in, password reset
  join("api", "user"), // account-level: own profile, theme, tenant switching
  join("api", "health"),
  join("api", "cron"), // platform-wide sweeps, not request-scoped
]

// Individually justified exceptions. Empty is the goal; an entry here is a
// claim that the call is safe for a reason the AST cannot see.
const ALLOWLIST: { file: string; reason: string }[] = []

function routeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return routeFiles(full)
    return entry.name === "route.ts" ? [full] : []
  })
}

// Helpers that build a filter whose `tenantId` is a required input and always
// part of the returned object, so a filter they produce is scoped by construction.
// buildProviderOverlapFilter: src/lib/service-fact/overlaps.ts (tenantId is a mandatory field).
const TENANT_SCOPED_FILTER_HELPERS = new Set(["buildProviderOverlapFilter"])

function subtreeMentionsTenantId(node: ts.Node): boolean {
  if (ts.isIdentifier(node) && node.text === "tenantId") return true
  if (
    ts.isCallExpression(node) &&
    ts.isIdentifier(node.expression) &&
    TENANT_SCOPED_FILTER_HELPERS.has(node.expression.text)
  ) {
    return true
  }
  return node.getChildren().some(subtreeMentionsTenantId)
}

// The filter is usually assembled before the call — `Client.find(query)`, or
// `insertMany(days.map((d) => ({ ...base, date: d })))`. Follow every identifier
// the argument names, whether passed directly or spread, back to its local
// declaration, so the common idiom is recognised rather than reported.
function referencedSourcesMentionTenantId(argument: ts.Node, sourceFile: ts.SourceFile): boolean {
  const names = new Set<string>()

  // Only the filter itself is followed: the whole argument when it is a bare
  // identifier, or the source of a spread. Following every nested identifier
  // would wave through `ServiceFact.find({ providerId: provider._id })` merely
  // because some earlier `const provider = ...findOne({ tenantId })` exists.
  if (ts.isIdentifier(argument)) names.add(argument.text)
  const collectSpreads = (node: ts.Node) => {
    if (ts.isSpreadAssignment(node) && ts.isIdentifier(node.expression)) names.add(node.expression.text)
    node.forEachChild(collectSpreads)
  }
  collectSpreads(argument)

  if (names.size === 0) return false

  let found = false
  const visit = (node: ts.Node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      names.has(node.name.text) &&
      node.initializer &&
      subtreeMentionsTenantId(node.initializer)
    ) {
      found = true
    }
    node.forEachChild(visit)
  }
  visit(sourceFile)
  return found
}

interface Violation {
  file: string
  line: number
  call: string
  problem: string
}

function findViolations(file: string): Violation[] {
  const source = readFileSync(file, "utf8")
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true)
  const relativePath = relative(process.cwd(), file).split(sep).join("/")
  const violations: Violation[] = []

  const report = (node: ts.Node, call: string, problem: string) => {
    const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart())
    violations.push({ file: relativePath, line: line + 1, call, problem })
  }

  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const target = node.expression.expression
      const method = node.expression.name.text

      if (ts.isIdentifier(target) && TENANT_SCOPED_MODELS.has(target.text)) {
        const call = `${target.text}.${method}`

        if (ID_ONLY_METHODS.has(method)) {
          report(node, call, "addresses a document by _id alone, which cannot be tenant-scoped")
        } else if (SCOPED_METHODS.has(method)) {
          const argument = node.arguments[0]
          if (!argument) {
            report(node, call, "called with no filter, so it spans every tenant")
          } else if (!subtreeMentionsTenantId(argument) && !referencedSourcesMentionTenantId(argument, sourceFile)) {
            report(node, call, "no tenantId in the query")
          }
        }
      }
    }
    node.forEachChild(visit)
  }

  visit(sourceFile)
  return violations
}

const files = routeFiles(API_ROOT)
  .filter((file) => {
    const relativePath = relative(process.cwd(), file)
    return !UNSCOPED_ROUTES.some((prefix) => relativePath.includes(prefix))
  })
  .filter((file) => {
    const relativePath = relative(process.cwd(), file).split(sep).join("/")
    return !ALLOWLIST.some((entry) => entry.file === relativePath)
  })

describe("tenant isolation (FR-019, SC-005)", () => {
  it("finds tenant-scoped routes to check", () => {
    // Guards the guard: a broken glob would make every assertion below vacuous.
    expect(files.length).toBeGreaterThan(10)
  })

  it.each(files.map((file) => [relative(process.cwd(), file).split(sep).join("/"), file]))(
    "%s scopes every query by tenantId",
    (_name, file) => {
      const violations = findViolations(file)
      const detail = violations.map((v) => `  ${v.file}:${v.line}  ${v.call} — ${v.problem}`).join("\n")
      expect(violations, violations.length ? `\n${detail}\n` : undefined).toEqual([])
    }
  )
})

function libFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return libFiles(full)
    return entry.name.endsWith(".ts") ? [full] : []
  })
}

// Shared libs query ServiceFact outside the routes; the same rule applies.
// demo.ts: ServiceFact.create receives documents from a local buildFact() whose
// returned object sets tenantId; the AST analysis cannot follow a call result.
const LIB_ALLOWLIST = new Set(["src/lib/demo.ts"])

const factLibFiles = libFiles(join(process.cwd(), "src", "lib"))
  .filter((file) => readFileSync(file, "utf8").includes("ServiceFact."))
  .filter((file) => !LIB_ALLOWLIST.has(relative(process.cwd(), file).split(sep).join("/")))

describe("tenant isolation in libs that query ServiceFact", () => {
  it("finds lib files to check", () => {
    expect(factLibFiles.length).toBeGreaterThan(2)
  })

  it.each(factLibFiles.map((file) => [relative(process.cwd(), file).split(sep).join("/"), file]))(
    "%s scopes every ServiceFact query by tenantId",
    (_name, file) => {
      const violations = findViolations(file)
      const detail = violations.map((v) => `  ${v.file}:${v.line}  ${v.call} — ${v.problem}`).join("\n")
      expect(violations, violations.length ? `\n${detail}\n` : undefined).toEqual([])
    }
  )
})

describe("the guard itself", () => {
  const analyse = (code: string) => {
    const sourceFile = ts.createSourceFile("probe.ts", code, ts.ScriptTarget.Latest, true)
    const found: string[] = []
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        const target = node.expression.expression
        const method = node.expression.name.text
        if (ts.isIdentifier(target) && TENANT_SCOPED_MODELS.has(target.text)) {
          if (ID_ONLY_METHODS.has(method)) {
            found.push("id-only")
          } else if (SCOPED_METHODS.has(method)) {
            const argument = node.arguments[0]
            if (!argument) found.push("no-filter")
            else if (!subtreeMentionsTenantId(argument) && !referencedSourcesMentionTenantId(argument, sourceFile))
              found.push("unscoped")
          }
        }
      }
      node.forEachChild(visit)
    }
    visit(sourceFile)
    return found
  }

  it("catches a query missing tenantId", () => {
    expect(analyse(`ServiceFact.find({ providerId })`)).toEqual(["unscoped"])
  })

  it("catches a query with no filter at all", () => {
    expect(analyse(`ServiceFact.find()`)).toEqual(["no-filter"])
  })

  it("catches addressing a scoped document by id alone", () => {
    expect(analyse(`ServiceFact.findById(id)`)).toEqual(["id-only"])
  })

  it("catches a missing $match on an aggregate", () => {
    expect(analyse(`ServiceFact.aggregate([{ $group: { _id: "$status" } }])`)).toEqual(["unscoped"])
  })

  it("accepts a scoped query", () => {
    expect(analyse(`ServiceFact.find({ tenantId: tenant._id, providerId })`)).toEqual([])
  })

  it("accepts a scoped aggregate", () => {
    expect(analyse(`ServiceFact.aggregate([{ $match: { tenantId: tenant._id } }])`)).toEqual([])
  })

  it("accepts tenantId reaching the call through a spread", () => {
    expect(
      analyse(`
        const base = { tenantId: tenant._id, clientId }
        ServiceFact.insertMany(days.map((day) => ({ ...base, date: day })))
      `)
    ).toEqual([])
  })

  it("still reports a spread whose source has no tenantId", () => {
    expect(
      analyse(`
        const base = { clientId }
        ServiceFact.insertMany(days.map((day) => ({ ...base, date: day })))
      `)
    ).toEqual(["unscoped"])
  })

  it("accepts a filter assembled into a local variable", () => {
    expect(
      analyse(`
        const query = { tenantId: tenant._id, status }
        Client.find(query)
      `)
    ).toEqual([])
  })

  it("does not accept an unscoped filter just because a nearby variable is scoped", () => {
    // The tempting shortcut — following every identifier in the argument —
    // would clear this, because `provider` was itself fetched with a tenantId.
    expect(
      analyse(`
        const provider = await Provider.findOne({ tenantId: tenant._id, userId })
        ServiceFact.find({ providerId: provider._id })
      `)
    ).toEqual(["unscoped"])
  })

  it("accepts a filter built by a tenant-scoped helper", () => {
    expect(
      analyse(`
        const filter = buildProviderOverlapFilter({ tenantId: tenant._id, providerId })
        if (filter) ServiceFact.find(filter)
      `)
    ).toEqual([])
  })

  it("still reports a filter built by an unknown helper", () => {
    expect(
      analyse(`
        const filter = buildSomethingElse({ providerId })
        ServiceFact.find(filter)
      `)
    ).toEqual(["unscoped"])
  })

  it("ignores models that are cross-tenant by design", () => {
    expect(analyse(`Tenant.findById(id); User.findOne({ email }); Subscription.find({})`)).toEqual([])
  })
})
