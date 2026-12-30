import { describe, it, expect } from "vitest"

describe("async it test", () => {
  it("async test", async () => {
    expect(true).toBe(true)
  })
})