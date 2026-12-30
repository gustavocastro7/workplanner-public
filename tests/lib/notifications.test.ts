import { describe, it, expect, vi, beforeEach } from "vitest"

import { mockQuery } from "../helpers/mongoose"

const mockServiceFact = { find: vi.fn() }

vi.mock("@/models/ServiceFact", () => ({ default: mockServiceFact }))

const notificationsModule = await import("@/lib/notifications")

beforeEach(() => {
  vi.clearAllMocks()
})

const base = {
  clientSnapshot: { name: "Client A" },
  items: [{ serviceSnapshot: { name: "Helper" } }],
  date: new Date("2026-08-01"),
  startTime: "09:00",
  endTime: "10:00",
}

describe("getNextDayAppointments", () => {
  it("falls back to the location note, then a placeholder, for a fact with no location", async () => {
    mockServiceFact.find.mockReturnValue(
      mockQuery([
        { ...base, _id: "f-1", locationNote: "Ask at the front desk" },
        { ...base, _id: "f-2", locationNote: undefined },
      ])
    )

    const rows = await notificationsModule.getNextDayAppointments("tenant-1", "provider-1", new Date("2026-08-01"))

    expect(rows[0]!.locationAddress).toBe("Ask at the front desk")
    expect(rows[1]!.locationAddress).toBe("Unknown Location")
  })

  it("prefers the location snapshot address, then the note, then the snapshot name", async () => {
    mockServiceFact.find.mockReturnValue(
      mockQuery([
        { ...base, locationSnapshot: { name: "HQ", address: "1 Main St" }, locationNote: "Back door" },
        { ...base, locationSnapshot: { name: "HQ" }, locationNote: "Back door" },
        { ...base, locationSnapshot: { name: "HQ" } },
      ])
    )

    const rows = await notificationsModule.getNextDayAppointments("tenant-1", "provider-1", new Date("2026-08-01"))

    expect(rows.map((r) => r.locationAddress)).toEqual(["1 Main St", "Back door", "HQ"])
  })

  it("lists the item service names joined by comma and reads the client from the snapshot", async () => {
    mockServiceFact.find.mockReturnValue(
      mockQuery([
        {
          ...base,
          items: [{ serviceSnapshot: { name: "Lawn" } }, { serviceSnapshot: { name: "Pool" } }],
          notes: "Gate code 1234",
        },
        { ...base, items: [] },
      ])
    )

    const rows = await notificationsModule.getNextDayAppointments("tenant-1", "provider-1", new Date("2026-08-01"))

    expect(rows[0]).toMatchObject({ clientName: "Client A", serviceName: "Lawn, Pool", notes: "Gate code 1234" })
    expect(rows[1]!.serviceName).toBe("Unknown Service")
  })

  it("queries scheduled and confirmed facts for the provider within the tenant", async () => {
    mockServiceFact.find.mockReturnValue(mockQuery([]))

    const rows = await notificationsModule.getNextDayAppointments("tenant-1", "provider-1", new Date("2026-08-01"))

    expect(rows).toEqual([])
    expect(mockServiceFact.find.mock.calls[0][0]).toMatchObject({
      tenantId: "tenant-1",
      providerId: "provider-1",
      status: { $in: ["scheduled", "confirmed"] },
    })
  })
})
