import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockServiceModel = {
  find: vi.fn(),
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  create: vi.fn(),
  countDocuments: vi.fn(),
}

vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))
vi.mock("@/middleware/api-key", () => ({
  withApiKey: (req: unknown, handler: (req: unknown, tenant: unknown, ctx: unknown) => unknown) =>
    handler(req, FAKE_TENANT, { keyId: "k1", tenantId: FAKE_TENANT._id }),
}))
vi.mock("@/models/Service", () => ({ default: mockServiceModel }))

const v1ServicesModule = await import("@/app/api/v1/services/route")
const v1ServicesByIdModule = await import("@/app/api/v1/services/[id]/route")

beforeEach(() => {
  vi.clearAllMocks()
})

const baseService = {
  _id: "svc-1",
  name: "Deep Cleaning",
  category: "cleaning",
  description: undefined,
  estimatedDuration: 120,
  isActive: true,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
}

describe("GET /api/v1/services", () => {
  it("returns paginated services scoped to the tenant", async () => {
    mockServiceModel.find.mockReturnValue(mockQuery([baseService]))
    mockServiceModel.countDocuments.mockResolvedValue(3)

    const { GET } = v1ServicesModule
    const response = await GET(jsonRequest("http://localhost/api/v1/services?limit=2&offset=1", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.total).toBe(3)
    expect(body.limit).toBe(2)
    expect(body.offset).toBe(1)
    expect(body.services[0].estimatedDuration).toBe(120)
    expect(mockServiceModel.find.mock.calls[0][0].tenantId).toBe("tenant-1")
  })

  it("applies isActive and category filters", async () => {
    mockServiceModel.find.mockReturnValue(mockQuery([]))
    mockServiceModel.countDocuments.mockResolvedValue(0)

    const { GET } = v1ServicesModule
    await GET(jsonRequest("http://localhost/api/v1/services?isActive=true&category=cleaning", undefined, "GET"))

    const query = mockServiceModel.find.mock.calls[0][0]
    expect(query.isActive).toBe(true)
    expect(query.category).toBe("cleaning")
  })

  it("rejects invalid pagination params with 400", async () => {
    const { GET } = v1ServicesModule
    const response = await GET(jsonRequest("http://localhost/api/v1/services?offset=-5", undefined, "GET"))

    expect(response.status).toBe(400)
  })
})

describe("POST /api/v1/services", () => {
  const validBody = {
    name: "Garden Care",
    category: "landscaping",
    estimatedDuration: 90,
  }

  it("creates a service and returns 201 with id", async () => {
    mockServiceModel.create.mockResolvedValue({ _id: "svc-new" })

    const { POST } = v1ServicesModule
    const response = await POST(jsonRequest("http://localhost/api/v1/services", validBody))
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body._id).toBe("svc-new")
    expect(mockServiceModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1", name: "Garden Care" })
    )
  })

  it("rejects missing category with 400", async () => {
    const { POST } = v1ServicesModule
    const response = await POST(
      jsonRequest("http://localhost/api/v1/services", { name: "No Category", estimatedDuration: 30 })
    )

    expect(response.status).toBe(400)
    expect(mockServiceModel.create).not.toHaveBeenCalled()
  })

  it("rejects non-positive duration with 400", async () => {
    const { POST } = v1ServicesModule
    const response = await POST(
      jsonRequest("http://localhost/api/v1/services", { ...validBody, estimatedDuration: 0 })
    )

    expect(response.status).toBe(400)
  })
})

describe("GET /api/v1/services/:id", () => {
  it("returns the service mapped to public shape", async () => {
    mockServiceModel.findOne.mockReturnValue(mockQuery(baseService))

    const { GET } = v1ServicesByIdModule
    const response = await GET(
      jsonRequest("http://localhost/api/v1/services/svc-1", undefined, "GET"),
      { params: Promise.resolve({ id: "svc-1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body._id).toBe("svc-1")
    expect(mockServiceModel.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1" })
    )
  })

  it("returns 404 for another tenant's service", async () => {
    mockServiceModel.findOne.mockReturnValue(mockQuery(null))

    const { GET } = v1ServicesByIdModule
    const response = await GET(
      jsonRequest("http://localhost/api/v1/services/foreign", undefined, "GET"),
      { params: Promise.resolve({ id: "foreign" }) }
    )

    expect(response.status).toBe(404)
  })
})

describe("PUT /api/v1/services/:id", () => {
  it("updates the service within tenant scope", async () => {
    mockServiceModel.findOneAndUpdate.mockResolvedValue({ _id: "svc-1" })

    const { PUT } = v1ServicesByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/v1/services/svc-1", { description: "Updated" }, "PUT"),
      { params: Promise.resolve({ id: "svc-1" }) }
    )

    expect(response.status).toBe(200)
    expect(mockServiceModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "svc-1", tenantId: "tenant-1" }),
      expect.objectContaining({ description: "Updated" }),
      expect.anything()
    )
  })

  it("rejects invalid body with 400 before touching the database", async () => {
    const { PUT } = v1ServicesByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/v1/services/svc-1", { estimatedDuration: -10 }, "PUT"),
      { params: Promise.resolve({ id: "svc-1" }) }
    )

    expect(response.status).toBe(400)
    expect(mockServiceModel.findOneAndUpdate).not.toHaveBeenCalled()
  })
})
