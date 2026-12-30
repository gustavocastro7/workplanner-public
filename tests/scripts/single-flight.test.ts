import { describe, it, expect } from "vitest"
import { createSingleFlight } from "../../scripts/lib/single-flight.mjs"

describe("createSingleFlight", () => {
  it("rejects a second call made while the first is still preparing", async () => {
    const flight = createSingleFlight()
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => { release = resolve })
    const first = flight.run(async () => { await gate; return "done" })
    const second = await flight.run(async () => "never")
    expect(second).toEqual({ busy: true })
    release()
    expect(await first).toEqual({ busy: false, value: "done" })
  })

  it("frees the lock after success and after a throw", async () => {
    const flight = createSingleFlight()
    await expect(flight.run(async () => { throw new Error("x") })).rejects.toThrow("x")
    expect(await flight.run(async () => 1)).toEqual({ busy: false, value: 1 })
  })
})
