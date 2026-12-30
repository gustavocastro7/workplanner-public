import { describe, it, expect } from "vitest"
import { existsSync } from "node:fs"
import { resolve } from "node:path"

const root = resolve(__dirname, "../..")

describe("legacy Appointment removal", () => {
  it("removes the legacy Appointment model", () => {
    expect(existsSync(resolve(root, "src/models/Appointment.ts"))).toBe(false)
  })

  it("removes the legacy admin appointments routes", () => {
    // Legacy routes that should not exist
    expect(existsSync(resolve(root, "src/app/api/admin/appointments/route.ts"))).toBe(false)
    expect(existsSync(resolve(root, "src/app/api/admin/appointments/[id]/route.ts"))).toBe(false)
  })

  it("no longer exports Appointment from the model barrel", async () => {
    const models = await import("@/models")
    expect("Appointment" in models).toBe(false)
    expect("ServiceFact" in models).toBe(true)
  })
})
