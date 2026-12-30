import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockConnectDB = vi.fn()
const mockService = {
  find: vi.fn(),
  countDocuments: vi.fn(),
  create: vi.fn(),
}

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown) => unknown) =>
    handler(req, FAKE_TENANT),
}))
vi.mock("@/models/Service", () => ({ default: mockService }))

const adminServicesModule = await import("@/app/api/admin/services/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/admin/services", () => {
  it("filters by isActive when provided", async () => {
    mockService.find.mockReturnValue(mockQuery([{ _id: "s1", name: "Lawn Mowing", isActive: true }]))
    mockService.countDocuments.mockResolvedValue(1)

    const { GET } = adminServicesModule
    const response = await GET(jsonRequest("http://localhost/api/admin/services?isActive=true", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.services).toHaveLength(1)
    expect(mockService.find).toHaveBeenCalledWith(expect.objectContaining({ tenantId: FAKE_TENANT._id, isActive: true }))
  })
})

describe("POST /api/admin/services", () => {
  it("creates an active service when required fields are present", async () => {
    mockService.create.mockResolvedValue({ _id: "s1", name: "Lawn Mowing", isActive: true })

    const { POST } = adminServicesModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/services", {
        name: "Lawn Mowing",
        category: "Landscaping",
        estimatedDuration: 45,
        defaultPrice: 80,
      })
    )
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.name).toBe("Lawn Mowing")
    expect(mockService.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: FAKE_TENANT._id, isActive: true, defaultPrice: 80 })
    )
  })

  it("rejects a service missing estimated duration", async () => {
    const { POST } = adminServicesModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/services", { name: "Lawn Mowing", category: "Landscaping", defaultPrice: 80 })
    )

    expect(response.status).toBe(400)
    expect(mockService.create).not.toHaveBeenCalled()
  })

  it("rejects a service missing default price", async () => {
    const { POST } = adminServicesModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/services", {
        name: "Lawn Mowing",
        category: "Landscaping",
        estimatedDuration: 45,
      })
    )

    expect(response.status).toBe(400)
    expect(mockService.create).not.toHaveBeenCalled()
  })

  it("creates a service with requiresLocation: false when provided", async () => {
    mockService.create.mockResolvedValue({ _id: "s2", name: "Helper", isActive: true, requiresLocation: false })

    const { POST } = adminServicesModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/services", {
        name: "Helper",
        category: "Support",
        estimatedDuration: 60,
        defaultPrice: 50,
        requiresLocation: false,
      })
    )
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.requiresLocation).toBe(false)
    expect(mockService.create).toHaveBeenCalledWith(expect.objectContaining({ requiresLocation: false }))
  })

  it("defaults requiresLocation to true when omitted", async () => {
    mockService.create.mockResolvedValue({ _id: "s1", name: "Lawn Mowing", isActive: true })

    const { POST } = adminServicesModule
    await POST(
      jsonRequest("http://localhost/api/admin/services", {
        name: "Lawn Mowing",
        category: "Landscaping",
        estimatedDuration: 45,
        defaultPrice: 80,
      })
    )

    expect(mockService.create).toHaveBeenCalledWith(expect.objectContaining({ requiresLocation: true }))
  })
})
