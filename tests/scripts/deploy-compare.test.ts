import { describe, it, expect } from "vitest"
import { compareDeploy } from "../../scripts/lib/deploy-compare.mjs"

const local = { version: "0.2.0", commit: "abc1234def5678abc1234def5678abc1234def56" }
const ok = (version: string | null, commit: string | null) => ({ reachable: true, version, commit })

describe("compareDeploy", () => {
  it("is current when version and commit match (prefix compare)", () => {
    const r = compareDeploy(local, ok("0.2.0", "abc1234def5678abc1234def5678abc1234def56"))
    expect(r.state).toBe("current")
    expect(compareDeploy(local, ok("0.2.0", "abc1234")).state).toBe("current")
  })

  it("is outdated when production runs an older version", () => {
    const r = compareDeploy(local, ok("0.1.9", "zzz"))
    expect(r.state).toBe("outdated")
    expect(r.reason).toContain("0.1.9")
    expect(r.reason).toContain("0.2.0")
  })

  it("is outdated when the version matches but the commit differs", () => {
    const r = compareDeploy(local, ok("0.2.0", "9999999"))
    expect(r.state).toBe("outdated")
    expect(r.reason).toContain("commits depois da release v0.2.0")
  })

  it("is ahead when production runs a newer version than local", () => {
    expect(compareDeploy(local, ok("0.3.0", "abc1234")).state).toBe("ahead")
  })

  it("is unknown when production is unreachable", () => {
    expect(compareDeploy(local, { reachable: false, version: null, commit: null }).state).toBe("unknown")
    expect(compareDeploy(local, null).state).toBe("unknown")
  })

  it("is unknown when production health has no version (old build)", () => {
    const r = compareDeploy(local, ok(null, null))
    expect(r.state).toBe("unknown")
    expect(r.reason).toContain("sem versão")
  })

  it("is unknown (never current) when the commit cannot be confirmed", () => {
    expect(compareDeploy(local, ok("0.2.0", null)).state).toBe("unknown")
    expect(compareDeploy({ version: "0.2.0", commit: null }, ok("0.2.0", "abc1234")).state).toBe("unknown")
  })

  it("is unknown when the deployed version is malformed", () => {
    expect(compareDeploy(local, ok("banana", "abc1234")).state).toBe("unknown")
  })

  it("does not treat tiny commit prefixes as a match", () => {
    expect(compareDeploy(local, ok("0.2.0", "abc")).state).toBe("outdated")
  })
})
