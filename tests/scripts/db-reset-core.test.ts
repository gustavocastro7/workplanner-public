import { describe, it, expect } from "vitest"
import {
  LOCAL_URI,
  LOCAL_DB,
  parseArgs,
  hostsOf,
  resolveTarget,
  preflight,
  checkConfirmation,
  backupDirName,
  summarize,
} from "../../scripts/lib/db-reset-core.mjs"

const SECRET_URI = "mongodb+srv://workplanner:p%40ss%3Aw0rd@cluster.example.mongodb.net/workplanner?retryWrites=true"

describe("parseArgs", () => {
  it("reads target and flags", () => {
    expect(parseArgs(["--target=local", "--yes"])).toEqual({ target: "local", yes: true, atlasConfirmed: false })
    expect(parseArgs(["--target=atlas", "--atlas-confirmed"])).toEqual({ target: "atlas", yes: false, atlasConfirmed: true })
  })

  it("defaults to no target and no flags", () => {
    expect(parseArgs([])).toEqual({ target: null, yes: false, atlasConfirmed: false })
  })

  it("rejects unknown arguments", () => {
    expect(() => parseArgs(["--force"])).toThrow(/Unknown argument/)
  })
})

describe("hostsOf", () => {
  it("extracts one host from an srv uri with encoded credentials", () => {
    expect(hostsOf(SECRET_URI)).toEqual(["cluster.example.mongodb.net"])
  })

  it("extracts every host of a multi-host uri and strips ports", () => {
    expect(hostsOf("mongodb://u:p@h1:27017,h2:27018/db?replicaSet=rs")).toEqual(["h1", "h2"])
  })

  it("returns [] for garbage", () => {
    expect(hostsOf("not a uri")).toEqual([])
  })
})

describe("resolveTarget", () => {
  it("uses the fixed local uri regardless of the environment", () => {
    const r = resolveTarget("local", { MONGODB_URI: SECRET_URI })
    expect(r).toEqual({ target: "local", uri: LOCAL_URI, dbName: LOCAL_DB, host: "127.0.0.1:4201" })
  })

  it("reads atlas from the environment", () => {
    const r = resolveTarget("atlas", { MONGODB_URI: SECRET_URI, MONGODB_DB: "prod" })
    expect(r.target).toBe("atlas")
    expect(r.uri).toBe(SECRET_URI)
    expect(r.dbName).toBe("prod")
    expect(r.host).toBe("cluster.example.mongodb.net")
  })

  it("defaults the atlas database name to workplanner", () => {
    expect(resolveTarget("atlas", { MONGODB_URI: SECRET_URI }).dbName).toBe("workplanner")
  })

  it("accepts a multi-host atlas uri", () => {
    const r = resolveTarget("atlas", { MONGODB_URI: "mongodb://u:p@h1:27017,h2:27017/db" })
    expect(r.host).toBe("h1,h2")
  })

  it("refuses atlas without MONGODB_URI", () => {
    expect(() => resolveTarget("atlas", {})).toThrow(/MONGODB_URI/)
  })

  it("refuses atlas when the uri points to a loopback host", () => {
    for (const uri of ["mongodb://localhost:27017/x", "mongodb://127.0.0.1:4201/x", "mongodb://[::1]:27017/x"]) {
      expect(() => resolveTarget("atlas", { MONGODB_URI: uri })).toThrow(/local/)
    }
  })

  it("refuses an unparseable atlas uri", () => {
    expect(() => resolveTarget("atlas", { MONGODB_URI: "nonsense" })).toThrow(/valid/)
  })

  it("refuses a missing or unknown target", () => {
    expect(() => resolveTarget(null, {})).toThrow(/target/)
    expect(() => resolveTarget("prod", {})).toThrow(/target/)
  })
})

describe("preflight", () => {
  it("requires BETA_USER_PASSWORD for atlas", () => {
    const r = preflight({ target: "atlas" } as never, {})
    expect(r.errors).toHaveLength(1)
    expect(r.errors[0]).toContain("BETA_USER_PASSWORD")
  })

  it("passes for atlas when BETA_USER_PASSWORD is set", () => {
    expect(preflight({ target: "atlas" } as never, { BETA_USER_PASSWORD: "x" })).toEqual({ errors: [], overrides: {} })
  })

  it("supplies a development default for local only when missing", () => {
    expect(preflight({ target: "local" } as never, {})).toEqual({
      errors: [],
      overrides: { BETA_USER_PASSWORD: "local-beta-123" },
    })
    expect(preflight({ target: "local" } as never, { BETA_USER_PASSWORD: "mine" }).overrides).toEqual({})
  })
})

describe("checkConfirmation", () => {
  const base = { dbName: "workplanner", typed: "", yes: false, atlasConfirmed: false }

  it("local accepts --yes", () => {
    expect(checkConfirmation({ ...base, target: "local", yes: true }).ok).toBe(true)
  })

  it("local accepts the typed database name", () => {
    expect(checkConfirmation({ ...base, target: "local", typed: "workplanner" }).ok).toBe(true)
  })

  it("rejects a wrong or empty typed name", () => {
    expect(checkConfirmation({ ...base, target: "local", typed: "workplaner" }).ok).toBe(false)
    expect(checkConfirmation({ ...base, target: "local", typed: "" }).ok).toBe(false)
  })

  it("atlas requires --atlas-confirmed", () => {
    const r = checkConfirmation({ ...base, target: "atlas", typed: "workplanner" })
    expect(r.ok).toBe(false)
    expect(r.reason).toContain("--atlas-confirmed")
  })

  it("atlas never accepts --yes in place of typing the name", () => {
    expect(checkConfirmation({ ...base, target: "atlas", yes: true, atlasConfirmed: true }).ok).toBe(false)
  })

  it("atlas accepts the typed name plus --atlas-confirmed", () => {
    expect(checkConfirmation({ ...base, target: "atlas", typed: "workplanner", atlasConfirmed: true }).ok).toBe(true)
  })
})

describe("backupDirName", () => {
  it("is filesystem-safe and sortable", () => {
    expect(backupDirName("local", new Date("2026-11-12T12:34:56.789Z"))).toBe("local-2026-11-12T12-34-56-789Z")
  })
})

describe("summarize", () => {
  it("lists host, database and counts but never the uri or credentials", () => {
    const resolved = resolveTarget("atlas", { MONGODB_URI: SECRET_URI })
    const text = summarize(resolved, { users: 3, tenants: 2 })
    expect(text).toContain("cluster.example.mongodb.net")
    expect(text).toContain("workplanner")
    expect(text).toContain("users: 3")
    expect(text).not.toContain("p%40ss")
    expect(text).not.toContain("w0rd")
    expect(text).not.toContain("mongodb+srv://")
  })
})
