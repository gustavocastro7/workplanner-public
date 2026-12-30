import { describe, it, expect } from "vitest"
import path from "node:path"
import { resolveStaticPath } from "../../scripts/lib/static-path.mjs"

const ROOT = path.resolve("docs/html")

describe("resolveStaticPath", () => {
  it("maps / to index.html", () => {
    expect(resolveStaticPath(ROOT, "/")).toBe(path.join(ROOT, "index.html"))
  })

  it("resolves nested assets and ignores the query string", () => {
    expect(resolveStaticPath(ROOT, "/assets/app.js?v=1")).toBe(
      path.join(ROOT, "assets", "app.js"),
    )
  })

  it("rejects parent traversal", () => {
    expect(resolveStaticPath(ROOT, "/../package.json")).toBeNull()
    expect(resolveStaticPath(ROOT, "/assets/../../package.json")).toBeNull()
  })

  it("rejects encoded traversal", () => {
    expect(resolveStaticPath(ROOT, "/%2e%2e/package.json")).toBeNull()
    expect(resolveStaticPath(ROOT, "/%2E%2E%2Fpackage.json")).toBeNull()
  })

  it("rejects backslash traversal and null bytes", () => {
    expect(resolveStaticPath(ROOT, "/..\\package.json")).toBeNull()
    expect(resolveStaticPath(ROOT, "/index.html%00.png")).toBeNull()
  })

  it("rejects malformed percent-encoding", () => {
    expect(resolveStaticPath(ROOT, "/%E0%A4%A")).toBeNull()
  })
})
