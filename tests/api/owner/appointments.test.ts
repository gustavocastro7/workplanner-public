import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockConnectDB = vi.fn()
const mockLocation = { find: vi.fn() }
const mockServiceFact = { find: vi.fn() }
const FAKE_USER = { id: "user-1" }

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_TENANT, FAKE_USER),
}))
vi.mock("@/models/Location", () => ({ default: mockLocation }))
vi.mock("@/models/ServiceFact", () => ({ default: mockServiceFact }))

const ownerAppointmentsModule = await import("@/app/api/owner/appointments/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/owner/appointments", () => {
  it("returns an empty list when the user has no linked locations", async () => {
    mockLocation.find.mockReturnValue(mockQuery([]))

    const { GET } = ownerAppointmentsModule
    const response = await GET(jsonRequest("http://localhost/api/owner/appointments?view=upcoming", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.appointments).toEqual([])
    expect(mockServiceFact.find).not.toHaveBeenCalled()
  })

  it("scopes upcoming appointments to the owner's linked locations only", async () => {
    mockLocation.find.mockReturnValue(mockQuery([{ _id: "loc-1" }]))
    mockServiceFact.find.mockReturnValue(
      mockQuery([{ _id: "a1", tenantId: "t", totalProviderPayment: 9, profit: 3, totalToCharge: 20, items: [{ serviceSnapshot: { name: "Mow" }, quantity: 1, unitPrice: 20 }], locationSnapshot: { name: "Home" } }])
    )

    const { GET } = ownerAppointmentsModule
    const response = await GET(jsonRequest("http://localhost/api/owner/appointments?view=upcoming", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.appointments).toHaveLength(1)
    expect(body.appointments[0]).toMatchObject({ _id: "a1", totalToCharge: 20, locationSnapshot: { name: "Home" } })
    expect(body.appointments[0]).not.toHaveProperty("totalProviderPayment")
    expect(body.appointments[0]).not.toHaveProperty("profit")
    expect(body.appointments[0]).not.toHaveProperty("tenantId")
    expect(mockServiceFact.find).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: FAKE_TENANT._id, locationId: { $in: ["loc-1"] }, status: { $ne: "canceled" } })
    )
  })

  it("queries past appointments for the history view", async () => {
    mockLocation.find.mockReturnValue(mockQuery([{ _id: "loc-1" }]))
    mockServiceFact.find.mockReturnValue(mockQuery([]))

    const { GET } = ownerAppointmentsModule
    await GET(jsonRequest("http://localhost/api/owner/appointments?view=history", undefined, "GET"))

    const query = mockServiceFact.find.mock.calls[0][0]
    expect(query).toHaveProperty("date.$lt")
    expect(query).not.toHaveProperty("status")
  })
})
