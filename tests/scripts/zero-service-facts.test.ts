import { describe, it, expect } from "vitest"
import {
  buildPlanSummary,
  describeConnection,
  evaluateGuards,
  findResidualBalanceWarnings,
  parseArgs,
} from "../../scripts/zero-service-facts-plan.ts"

describe("parseArgs", () => {
  it("defaults to a dry run", () => {
    expect(parseArgs([])).toEqual({ confirm: false, productionAck: false, unknown: [] })
  })

  it("reads the flags and collects unknown ones", () => {
    expect(parseArgs(["--confirm", "--i-know-this-is-production", "--bogus"])).toEqual({
      confirm: true,
      productionAck: true,
      unknown: ["--bogus"],
    })
  })

  it("accepts an explicit --dry-run", () => {
    expect(parseArgs(["--dry-run"]).unknown).toEqual([])
  })
})

describe("evaluateGuards", () => {
  const base = { dbName: "workplanner", env: {} as Record<string, string | undefined> }

  it("is a dry run without --confirm", () => {
    expect(evaluateGuards({ ...base, args: parseArgs([]) })).toEqual({ mode: "dry-run", reasons: [] })
  })

  it("ignores a stray confirm env when --confirm is absent", () => {
    const result = evaluateGuards({ ...base, args: parseArgs([]), env: { ZERO_FACTS_CONFIRM: "workplanner" } })
    expect(result.mode).toBe("dry-run")
  })

  it("refuses --confirm without the env guard", () => {
    const result = evaluateGuards({ ...base, args: parseArgs(["--confirm"]) })
    expect(result.mode).toBe("refuse")
    expect(result.reasons.join(" ")).toContain("ZERO_FACTS_CONFIRM")
  })

  it("refuses --confirm when the env guard names another database", () => {
    const result = evaluateGuards({ ...base, args: parseArgs(["--confirm"]), env: { ZERO_FACTS_CONFIRM: "other" } })
    expect(result.mode).toBe("refuse")
  })

  it("writes when --confirm and the env guard match", () => {
    const result = evaluateGuards({
      ...base,
      args: parseArgs(["--confirm"]),
      env: { ZERO_FACTS_CONFIRM: "workplanner" },
    })
    expect(result).toEqual({ mode: "write", reasons: [] })
  })

  it("refuses in production without the production flag, even for a dry run", () => {
    const result = evaluateGuards({ ...base, args: parseArgs([]), env: { NODE_ENV: "production" } })
    expect(result.mode).toBe("refuse")
    expect(result.reasons.join(" ")).toContain("--i-know-this-is-production")
  })

  it("refuses a production write with only some guards", () => {
    const result = evaluateGuards({
      ...base,
      args: parseArgs(["--confirm"]),
      env: { NODE_ENV: "production" },
    })
    expect(result.mode).toBe("refuse")
    expect(result.reasons.length).toBe(2)
  })

  it("writes in production only with every guard present", () => {
    const result = evaluateGuards({
      ...base,
      args: parseArgs(["--confirm", "--i-know-this-is-production"]),
      env: { NODE_ENV: "production", ZERO_FACTS_CONFIRM: "workplanner" },
    })
    expect(result.mode).toBe("write")
  })

  it("refuses unknown arguments", () => {
    const result = evaluateGuards({ ...base, args: parseArgs(["--confrim"]) })
    expect(result.mode).toBe("refuse")
    expect(result.reasons.join(" ")).toContain("--confrim")
  })
})

describe("describeConnection", () => {
  it("never exposes credentials", () => {
    const text = describeConnection("mongodb+srv://user:s3cret@cluster0.abc.mongodb.net/?retryWrites=true", "db1")
    expect(text).toContain("cluster0.abc.mongodb.net")
    expect(text).toContain("db1")
    expect(text).not.toContain("s3cret")
    expect(text).not.toContain("user")
  })

  it("handles multi-host URIs and passwords containing @", () => {
    const text = describeConnection("mongodb://u:p@ss@a.example:27017,b.example:27017/x", "db1")
    expect(text).toContain("a.example:27017,b.example:27017")
    expect(text).not.toContain("p@ss")
  })

  it("handles a URI without credentials", () => {
    expect(describeConnection("mongodb://localhost:27017", "db1")).toContain("localhost:27017")
  })
})

describe("buildPlanSummary", () => {
  it("lists counts and per-account deltas", () => {
    const text = buildPlanSummary({
      appointments: 120,
      serviceFacts: 40,
      accounts: [
        { id: "a1", type: "client", removedTransactions: 3, remainingTransactions: 0, delta: 150.5, balanceBefore: 200, balanceAfter: 49.5 },
      ],
    })
    expect(text).toContain("120 appointments")
    expect(text).toContain("40 service facts")
    expect(text).toContain("3 ledger entries")
    expect(text).toContain("1 financial accounts")
    expect(text).toContain("a1")
    expect(text).toContain("200.00 -> 49.50")
  })
})

describe("findResidualBalanceWarnings", () => {
  const account = { id: "a1", type: "client", removedTransactions: 2, delta: 10, balanceBefore: 30 }

  it("warns when an emptied account would keep a non-zero balance", () => {
    const warnings = findResidualBalanceWarnings([
      { ...account, remainingTransactions: 0, balanceAfter: 20 },
      { ...account, id: "a2", remainingTransactions: 0, balanceAfter: 0 },
      { ...account, id: "a3", remainingTransactions: 1, balanceAfter: 20 },
    ])
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain("a1")
    expect(warnings[0]).toContain("20.00")
  })
})
