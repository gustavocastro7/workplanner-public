import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockConnectDB = vi.fn()
const mockLocation = {
  find: vi.fn(),
  countDocuments: vi.fn(),
  create: vi.fn(),
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  findOneAndDelete: vi.fn(),
}

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown) => unknown) =>
    handler(req, FAKE_TENANT),
}))
vi.mock("@/models/Location", () => ({ default: mockLocation }))

const adminLocationsModule = await import("@/app/api/admin/locations/route")
const adminLocationsByIdModule = await import("@/app/api/admin/locations/[id]/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/admin/locations", () => {
  it("filters locations by clientId when provided", async () => {
    mockLocation.find.mockReturnValue(mockQuery([{ _id: "l1", name: "HQ" }]))
    mockLocation.countDocuments.mockResolvedValue(1)

    const { GET } = adminLocationsModule
    const response = await GET(jsonRequest("http://localhost/api/admin/locations?clientId=c1", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.locations).toHaveLength(1)
    expect(mockLocation.find).toHaveBeenCalledWith(expect.objectContaining({ tenantId: FAKE_TENANT._id, clientId: "c1" }))
  })
})

describe("POST /api/admin/locations", () => {
  it("creates a location scoped to the client and tenant", async () => {
    mockLocation.create.mockResolvedValue({ _id: "l1", name: "HQ", clientId: "c1" })

    const { POST } = adminLocationsModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/locations", {
        clientId: "c1",
        name: "HQ",
        address: "123 Main St",
        city: "Springfield",
        state: "SP",
        zip: "00000-000",
      })
    )
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.name).toBe("HQ")
    expect(mockLocation.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: FAKE_TENANT._id, clientId: "c1" }))
  })

  it("rejects a location missing required fields", async () => {
    const { POST } = adminLocationsModule
    const response = await POST(jsonRequest("http://localhost/api/admin/locations", { name: "HQ" }))

    expect(response.status).toBe(400)
    expect(mockLocation.create).not.toHaveBeenCalled()
  })

  it("creates a location with only clientId and name, no address required", async () => {
    mockLocation.create.mockResolvedValue({ _id: "l2", name: "Combinar com Ana", clientId: "c1" })

    const { POST } = adminLocationsModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/locations", { clientId: "c1", name: "Combinar com Ana" })
    )
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.name).toBe("Combinar com Ana")
    expect(mockLocation.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: FAKE_TENANT._id, clientId: "c1", name: "Combinar com Ana" })
    )
  })
})

describe("PUT /api/admin/locations/[id]", () => {
  it("updates the location scoped to the tenant", async () => {
    mockLocation.findOneAndUpdate.mockResolvedValue({ _id: "l1", name: "Casa", city: "Itajaí" })

    const { PUT } = adminLocationsByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/locations/l1", { name: "Casa", city: "Itajaí" }, "PUT"),
      { params: Promise.resolve({ id: "l1" }) }
    )

    expect(response.status).toBe(200)
    expect(mockLocation.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: "l1", tenantId: FAKE_TENANT._id },
      expect.objectContaining({ name: "Casa", city: "Itajaí" }),
      { new: true, runValidators: true }
    )
  })

  it("returns 404 when the location is not in the tenant", async () => {
    mockLocation.findOneAndUpdate.mockResolvedValue(null)

    const { PUT } = adminLocationsByIdModule
    const response = await PUT(jsonRequest("http://localhost/api/admin/locations/x", { name: "X" }, "PUT"), {
      params: Promise.resolve({ id: "x" }),
    })

    expect(response.status).toBe(404)
  })
})
