import { describe, it, expect } from "vitest"
import { loadBrowserScript } from "./load-script"

const win: Record<string, any> = { DOCS_DATA: {} }
for (const file of ["architecture", "features", "runbooks", "links"]) {
  loadBrowserScript(`docs/html/data/${file}.js`, win)
}
const D = win.DOCS_DATA

describe("docs data", () => {
  it("has the 10 runbooks with unique ids", () => {
    const ids = D.runbooks.map((r: { id: string }) => r.id)
    expect(ids).toHaveLength(10)
    expect(new Set(ids).size).toBe(10)
  })

  it("has non-empty, unique step ids inside each runbook", () => {
    for (const rb of D.runbooks) {
      expect(rb.title).toBeTruthy()
      expect(rb.steps.length).toBeGreaterThan(0)
      const stepIds = rb.steps.map((s: { id: string }) => s.id)
      expect(new Set(stepIds).size).toBe(stepIds.length)
      for (const s of rb.steps) expect(s.text.trim()).not.toBe("")
    }
  })

  it("runbook and step ids never contain ':'", () => {
    for (const rb of D.runbooks) {
      expect(rb.id).not.toContain(":")
      for (const s of rb.steps) expect(s.id).not.toContain(":")
    }
  })

  it("documents the four roles and the 42xx container ports", () => {
    expect(D.features.roles.map((r: { id: string }) => r.id)).toEqual([
      "admin",
      "provider",
      "owner",
      "superadmin",
    ])
    expect(D.architecture.containers.map((c: { port: number }) => c.port)).toEqual([
      4200, 4201, 4202, 4203,
    ])
  })

  it("links.notion is null or an https URL", () => {
    const n = D.links.notion
    expect(n === null || /^https:\/\//.test(n)).toBe(true)
  })
})
