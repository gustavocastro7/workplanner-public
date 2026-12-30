import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, FAKE_USER, jsonRequest } from "../../helpers/tenant"

const mockConnectDB = vi.fn()
const mockLogAction = vi.fn()
const mockService = {
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
}

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (
    req: unknown,
    handler: (req: unknown, tenant: unknown, user: unknown) => unknown
  ) => handler(req, FAKE_TENANT, FAKE_USER),
}))
vi.mock("@/models/Service", () => ({ default: mockService }))

const route = await import("@/app/api/admin/services/[id]/route")

const VALID_ID = "64b7f0c2a1b2c3d4e5f60718"

function leanOf<T>(value: T) {
  return { lean: () => Promise.resolve(value) }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/admin/services/[id]", () => {
  it("returns the service scoped to the tenant", async () => {
    mockService.findOne.mockReturnValue(leanOf({ _id: VALID_ID, name: "Lawn" }))

    const response = await route.GET(jsonRequest("http://localhost/x", undefined, "GET"), {
      params: Promise.resolve({ id: VALID_ID }),
    })

    expect(response.status).toBe(200)
    expect(mockService.findOne).toHaveBeenCalledWith({ _id: VALID_ID, tenantId: FAKE_TENANT._id })
  })

  it("returns 404 for an id that is not an ObjectId", async () => {
    const response = await route.GET(jsonRequest("http://localhost/x", undefined, "GET"), {
      params: Promise.resolve({ id: "nope" }),
    })

    expect(response.status).toBe(404)
    expect(mockService.findOne).not.toHaveBeenCalled()
  })
})

describe("PUT /api/admin/services/[id]", () => {
  it("updates only the provided fields, scoped to the tenant", async () => {
    mockService.findOne.mockReturnValue(leanOf({ _id: VALID_ID, name: "Lawn", defaultPrice: 80 }))
    mockService.findOneAndUpdate.mockResolvedValue({ _id: VALID_ID, name: "Lawn Pro", defaultPrice: 90 })

    const response = await route.PUT(
      jsonRequest("http://localhost/x", { name: "Lawn Pro", defaultPrice: 90 }, "PUT"),
      { params: Promise.resolve({ id: VALID_ID }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.name).toBe("Lawn Pro")
    expect(mockService.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: VALID_ID, tenantId: FAKE_TENANT._id },
      { $set: { name: "Lawn Pro", defaultPrice: 90 } },
      { new: true, runValidators: true }
    )
    expect(mockLogAction).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: FAKE_TENANT._id, action: "updated", entity: "Service", entityId: VALID_ID })
    )
  })

  it("allows deactivating a service", async () => {
    mockService.findOne.mockReturnValue(leanOf({ _id: VALID_ID, isActive: true }))
    mockService.findOneAndUpdate.mockResolvedValue({ _id: VALID_ID, isActive: false })

    const response = await route.PUT(jsonRequest("http://localhost/x", { isActive: false }, "PUT"), {
      params: Promise.resolve({ id: VALID_ID }),
    })

    expect(response.status).toBe(200)
    expect(mockService.findOneAndUpdate).toHaveBeenCalledWith(
      expect.anything(),
      { $set: { isActive: false } },
      expect.anything()
    )
  })

  it("returns 404 when the service belongs to another tenant", async () => {
    mockService.findOne.mockReturnValue(leanOf(null))

    const response = await route.PUT(jsonRequest("http://localhost/x", { name: "X" }, "PUT"), {
      params: Promise.resolve({ id: VALID_ID }),
    })

    expect(response.status).toBe(404)
    expect(mockService.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it("rejects a negative default price", async () => {
    const response = await route.PUT(jsonRequest("http://localhost/x", { defaultPrice: -1 }, "PUT"), {
      params: Promise.resolve({ id: VALID_ID }),
    })

    expect(response.status).toBe(400)
    expect(mockService.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it("rejects an empty name", async () => {
    const response = await route.PUT(jsonRequest("http://localhost/x", { name: "  " }, "PUT"), {
      params: Promise.resolve({ id: VALID_ID }),
    })

    expect(response.status).toBe(400)
  })

  it("rejects a non-positive estimated duration", async () => {
    const response = await route.PUT(jsonRequest("http://localhost/x", { estimatedDuration: 0 }, "PUT"), {
      params: Promise.resolve({ id: VALID_ID }),
    })

    expect(response.status).toBe(400)
  })

  it("rejects an empty body", async () => {
    const response = await route.PUT(jsonRequest("http://localhost/x", {}, "PUT"), {
      params: Promise.resolve({ id: VALID_ID }),
    })

    expect(response.status).toBe(400)
  })

  it("returns 404 for an id that is not an ObjectId", async () => {
    const response = await route.PUT(jsonRequest("http://localhost/x", { name: "X" }, "PUT"), {
      params: Promise.resolve({ id: "nope" }),
    })

    expect(response.status).toBe(404)
  })
})
