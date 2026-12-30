import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockClientModel = {
  find: vi.fn(),
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  findOneAndDelete: vi.fn(),
  create: vi.fn(),
  countDocuments: vi.fn(),
}
const mockLocationModel = {
  deleteMany: vi.fn().mockResolvedValue({ deletedCount: 2 }),
}

vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))
vi.mock("@/middleware/api-key", () => ({
  withApiKey: (req: unknown, handler: (req: unknown, tenant: unknown, ctx: unknown) => unknown) =>
    handler(req, FAKE_TENANT, { keyId: "k1", tenantId: FAKE_TENANT._id }),
}))
vi.mock("@/models/Client", () => ({ default: mockClientModel }))
vi.mock("@/models/Location", () => ({ default: mockLocationModel }))

const v1ClientsModule = await import("@/app/api/v1/clients/route")
const v1ClientsByIdModule = await import("@/app/api/v1/clients/[id]/route")

beforeEach(() => {
  vi.clearAllMocks()
})

const baseClient = {
  _id: "client-1",
  name: "Acme Corp",
  businessName: undefined,
  document: undefined,
  email: "contact@acme.test",
  phone: "+55 11 99999-0000",
  status: "active",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
}

describe("GET /api/v1/clients", () => {
  it("returns paginated clients scoped to the API key tenant", async () => {
    mockClientModel.find.mockReturnValue(mockQuery([baseClient]))
    mockClientModel.countDocuments.mockResolvedValue(42)

    const { GET } = v1ClientsModule
    const response = await GET(jsonRequest("http://localhost/api/v1/clients?limit=10&offset=5&sort=name", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.total).toBe(42)
    expect(body.limit).toBe(10)
    expect(body.offset).toBe(5)
    expect(body.clients[0].name).toBe("Acme Corp")
    expect(mockClientModel.find.mock.calls[0][0].tenantId).toBe("tenant-1")
    expect(mockClientModel.countDocuments).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1" })
    )
  })

  it("applies status and search filters", async () => {
    mockClientModel.find.mockReturnValue(mockQuery([]))
    mockClientModel.countDocuments.mockResolvedValue(0)

    const { GET } = v1ClientsModule
    await GET(jsonRequest("http://localhost/api/v1/clients?status=active&search=acme", undefined, "GET"))

    const query = mockClientModel.find.mock.calls[0][0]
    expect(query.status).toBe("active")
    expect(query.name).toEqual(expect.objectContaining({ $regex: "acme" }))
  })

  it("rejects invalid pagination params with 400", async () => {
    const { GET } = v1ClientsModule
    const response = await GET(jsonRequest("http://localhost/api/v1/clients?limit=-1", undefined, "GET"))

    expect(response.status).toBe(400)
  })
})

describe("POST /api/v1/clients", () => {
  it("creates a client and returns 201 with id", async () => {
    mockClientModel.create.mockResolvedValue({ _id: "client-new" })

    const { POST } = v1ClientsModule
    const response = await POST(
      jsonRequest("http://localhost/api/v1/clients", { name: "New Client", email: "new@x.test" })
    )
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body._id).toBe("client-new")
    expect(mockClientModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1", name: "New Client" })
    )
  })

  it("rejects missing name with 400", async () => {
    const { POST } = v1ClientsModule
    const response = await POST(jsonRequest("http://localhost/api/v1/clients", { email: "no-name@x.test" }))

    expect(response.status).toBe(400)
    const body = await response.json()
    expect(body.error).toBe("Validation error")
    expect(body.details.length).toBeGreaterThan(0)
  })

  it("rejects invalid email format with 400", async () => {
    const { POST } = v1ClientsModule
    const response = await POST(jsonRequest("http://localhost/api/v1/clients", { name: "X", email: "not-an-email" }))

    expect(response.status).toBe(400)
  })
})

describe("GET /api/v1/clients/:id", () => {
  it("returns the client mapped to public shape", async () => {
    mockClientModel.findOne.mockReturnValue(mockQuery(baseClient))

    const { GET } = v1ClientsByIdModule
    const response = await GET(
      jsonRequest("http://localhost/api/v1/clients/client-1", undefined, "GET"),
      { params: Promise.resolve({ id: "client-1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body._id).toBe("client-1")
    expect(body.createdAt).toBe("2026-01-01T00:00:00.000Z")
    expect(mockClientModel.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1" })
    )
  })

  it("returns 404 for another tenant's client", async () => {
    mockClientModel.findOne.mockReturnValue(mockQuery(null))

    const { GET } = v1ClientsByIdModule
    const response = await GET(
      jsonRequest("http://localhost/api/v1/clients/other-tenants-client", undefined, "GET"),
      { params: Promise.resolve({ id: "other-tenants-client" }) }
    )

    expect(response.status).toBe(404)
  })
})

describe("PUT /api/v1/clients/:id", () => {
  it("updates the client within tenant scope", async () => {
    mockClientModel.findOneAndUpdate.mockResolvedValue({ _id: "client-1" })

    const { PUT } = v1ClientsByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/v1/clients/client-1", { phone: "+55 11 88888-1111" }, "PUT"),
      { params: Promise.resolve({ id: "client-1" }) }
    )

    expect(response.status).toBe(200)
    expect(mockClientModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "client-1", tenantId: "tenant-1" }),
      expect.objectContaining({ phone: "+55 11 88888-1111" }),
      expect.anything()
    )
  })

  it("returns 404 when client does not exist in tenant", async () => {
    mockClientModel.findOneAndUpdate.mockResolvedValue(null)

    const { PUT } = v1ClientsByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/v1/clients/ghost", { name: "X" }, "PUT"),
      { params: Promise.resolve({ id: "ghost" }) }
    )

    expect(response.status).toBe(404)
  })
})

describe("DELETE /api/v1/clients/:id", () => {
  it("hard-deletes the client and its locations", async () => {
    mockClientModel.findOneAndDelete.mockResolvedValue({ _id: "client-1" })

    const { DELETE } = v1ClientsByIdModule
    const response = await DELETE(
      jsonRequest("http://localhost/api/v1/clients/client-1", undefined, "DELETE"),
      { params: Promise.resolve({ id: "client-1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
    expect(mockLocationModel.deleteMany).toHaveBeenCalledWith(
      expect.objectContaining({ clientId: "client-1", tenantId: "tenant-1" })
    )
  })

  it("returns 404 when nothing was deleted", async () => {
    mockClientModel.findOneAndDelete.mockResolvedValue(null)

    const { DELETE } = v1ClientsByIdModule
    const response = await DELETE(
      jsonRequest("http://localhost/api/v1/clients/ghost", undefined, "DELETE"),
      { params: Promise.resolve({ id: "ghost" }) }
    )

    expect(response.status).toBe(404)
    expect(mockLocationModel.deleteMany).not.toHaveBeenCalled()
  })
})
