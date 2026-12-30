import { describe, it, expect } from "vitest"
import { loadBrowserScript } from "./load-script"

const win = loadBrowserScript("docs/html/assets/checklist.js")
const CL = win.DocsChecklist

const runbook = { id: "tenant", steps: [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }] }

function fakeStorage(initial?: string) {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set(CL.KEY, initial)
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  }
}

describe("progress", () => {
  it("counts only the steps of the given runbook", () => {
    const checks = { "tenant:a": true, "tenant:b": true, "other:a": true }
    expect(CL.progress(runbook, checks)).toEqual({ done: 2, total: 4, percent: 50 })
  })

  it("handles an empty runbook without dividing by zero", () => {
    expect(CL.progress({ id: "x", steps: [] }, {})).toEqual({ done: 0, total: 0, percent: 0 })
  })
})

describe("toggle", () => {
  it("adds and removes a step without mutating the input", () => {
    const start = {}
    const on = CL.toggle(start, "tenant", "a")
    expect(on).toEqual({ "tenant:a": true })
    expect(start).toEqual({})
    expect(CL.toggle(on, "tenant", "a")).toEqual({})
  })
})

describe("resetRunbook", () => {
  it("removes only that runbook, even when ids share a prefix", () => {
    const checks = { "tenant:a": true, "tenant-setup:a": true, "other:z": true }
    expect(CL.resetRunbook(checks, "tenant")).toEqual({
      "tenant-setup:a": true,
      "other:z": true,
    })
  })
})

describe("load / save", () => {
  it("returns {} for missing, invalid JSON and non-object values", () => {
    expect(CL.load(fakeStorage())).toEqual({})
    expect(CL.load(fakeStorage("{broken"))).toEqual({})
    expect(CL.load(fakeStorage("[1,2]"))).toEqual({})
    expect(CL.load(fakeStorage("null"))).toEqual({})
  })

  it("returns {} when storage access throws", () => {
    const throwing = { getItem: () => { throw new Error("blocked") }, setItem: () => {} }
    expect(CL.load(throwing)).toEqual({})
    expect(CL.load(null)).toEqual({})
  })

  it("round-trips through storage", () => {
    const storage = fakeStorage()
    expect(CL.save(storage, { "tenant:a": true })).toBe(true)
    expect(CL.load(storage)).toEqual({ "tenant:a": true })
  })

  it("save returns false when storage throws or is missing", () => {
    const throwing = { getItem: () => null, setItem: () => { throw new Error("quota") } }
    expect(CL.save(throwing, {})).toBe(false)
    expect(CL.save(null, {})).toBe(false)
  })
})
