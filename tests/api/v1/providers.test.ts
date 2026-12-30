import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockProviderModel = {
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
vi.mock("@/models/Provider", () => ({ Provider: mockProviderModel }))

const v1ProvidersModule = await import("@/app/api/v1/providers/route")
const v1ProvidersByIdModule = await import("@/app/api/v1/providers/[id]/route")

beforeEach(() => {
  vi.clearAllMocks()
})

const baseProvider = {
  _id: "prov-1",
  name: "John Doe",
  document: undefined,
  email: "john@x.test",
  phone: undefined,
  isActive: true,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
}

describe("GET /api/v1/providers", () => {
  it("returns paginated providers scoped to the tenant", async () => {
    mockProviderModel.find.mockReturnValue(mockQuery([baseProvider]))
    mockProviderModel.countDocuments.mockResolvedValue(7)

    const { GET } = v1ProvidersModule
    const response = await GET(jsonRequest("http://localhost/api/v1/providers?limit=3", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.total).toBe(7)
    expect(body.providers[0].name).toBe("John Doe")
    expect(mockProviderModel.find.mock.calls[0][0].tenantId).toBe("tenant-1")
  })

  it("rejects invalid pagination params with 400", async () => {
    const { GET } = v1ProvidersModule
    const response = await GET(jsonRequest("http://localhost/api/v1/providers?limit=abc", undefined, "GET"))

    expect(response.status).toBe(400)
  })
})

describe("POST /api/v1/providers", () => {
  it("creates a provider and returns 201 with id", async () => {
    mockProviderModel.create.mockResolvedValue({ _id: "prov-new" })

    const { POST } = v1ProvidersModule
    const response = await POST(
      jsonRequest("http://localhost/api/v1/providers", { name: "Jane Roe", email: "jane@x.test" })
    )
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body._id).toBe("prov-new")
    expect(mockProviderModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1", name: "Jane Roe" })
    )
  })

  it("rejects missing name with 400", async () => {
    const { POST } = v1ProvidersModule
    const response = await POST(jsonRequest("http://localhost/api/v1/providers", { email: "no-name@x.test" }))

    expect(response.status).toBe(400)
    expect(mockProviderModel.create).not.toHaveBeenCalled()
  })
})

describe("GET /api/v1/providers/:id", () => {
  it("returns the provider mapped to public shape", async () => {
    mockProviderModel.findOne.mockReturnValue(mockQuery(baseProvider))

    const { GET } = v1ProvidersByIdModule
    const response = await GET(
      jsonRequest("http://localhost/api/v1/providers/prov-1", undefined, "GET"),
      { params: Promise.resolve({ id: "prov-1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body._id).toBe("prov-1")
    expect(body.isActive).toBe(true)
    expect(mockProviderModel.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1" })
    )
  })

  it("returns 404 for another tenant's provider", async () => {
    mockProviderModel.findOne.mockReturnValue(mockQuery(null))

    const { GET } = v1ProvidersByIdModule
    const response = await GET(
      jsonRequest("http://localhost/api/v1/providers/foreign", undefined, "GET"),
      { params: Promise.resolve({ id: "foreign" }) }
    )

    expect(response.status).toBe(404)
  })
})

describe("PUT /api/v1/providers/:id", () => {
  it("updates the provider within tenant scope", async () => {
    mockProviderModel.findOneAndUpdate.mockResolvedValue({ _id: "prov-1" })

    const { PUT } = v1ProvidersByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/v1/providers/prov-1", { phone: "+55 47 91234-5678" }, "PUT"),
      { params: Promise.resolve({ id: "prov-1" }) }
    )

    expect(response.status).toBe(200)
    expect(mockProviderModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "prov-1", tenantId: "tenant-1" }),
      expect.objectContaining({ phone: "+55 47 91234-5678" }),
      expect.anything()
    )
  })
})

describe("DELETE /api/v1/providers/:id", () => {
  it("soft-deletes by deactivating instead of removing", async () => {
    mockProviderModel.findOneAndUpdate.mockResolvedValue({ _id: "prov-1", isActive: false })

    const { DELETE } = v1ProvidersByIdModule
    const response = await DELETE(
      jsonRequest("http://localhost/api/v1/providers/prov-1", undefined, "DELETE"),
      { params: Promise.resolve({ id: "prov-1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
    expect(mockProviderModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "prov-1", tenantId: "tenant-1" }),
      expect.objectContaining({ isActive: false }),
      expect.anything()
    )
  })

  it("returns 404 when provider does not exist in tenant", async () => {
    mockProviderModel.findOneAndUpdate.mockResolvedValue(null)

    const { DELETE } = v1ProvidersByIdModule
    const response = await DELETE(
      jsonRequest("http://localhost/api/v1/providers/ghost", undefined, "DELETE"),
      { params: Promise.resolve({ id: "ghost" }) }
    )

    expect(response.status).toBe(404)
  })
})
