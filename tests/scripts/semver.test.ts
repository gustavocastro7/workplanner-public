import { describe, it, expect } from "vitest"
import { parse, bump, compare, releasePlan } from "../../scripts/lib/semver.mjs"

describe("parse", () => {
  it("parses MAJOR.MINOR.PATCH", () => {
    expect(parse("1.2.3")).toEqual([1, 2, 3])
    expect(parse(" 0.1.0 ")).toEqual([0, 1, 0])
  })

  it("rejects prereleases, short forms and garbage", () => {
    for (const bad of ["1.2", "1.2.3-beta.1", "v1.2.3", "a.b.c", "", "1.2.3.4"]) {
      expect(() => parse(bad)).toThrow()
    }
  })
})

describe("bump", () => {
  it("increments patch, minor and major, zeroing the lower parts", () => {
    expect(bump("0.1.0", "patch")).toBe("0.1.1")
    expect(bump("0.1.9", "minor")).toBe("0.2.0")
    expect(bump("1.4.7", "major")).toBe("2.0.0")
  })

  it("rejects an unknown kind", () => {
    expect(() => bump("1.0.0", "huge")).toThrow(/patch|minor|major/)
  })
})

describe("compare", () => {
  it("orders numerically, not lexically", () => {
    expect(compare("1.10.0", "1.9.0")).toBe(1)
    expect(compare("1.0.0", "1.0.0")).toBe(0)
    expect(compare("0.9.9", "1.0.0")).toBe(-1)
  })
})

describe("releasePlan", () => {
  it("builds the next version, tag and commit message", () => {
    expect(releasePlan({ current: "0.1.0", kind: "minor" })).toEqual({
      next: "0.2.0",
      tag: "v0.2.0",
      message: "chore(release): v0.2.0",
    })
  })
})
