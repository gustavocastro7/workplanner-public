import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockConnectDB = vi.fn()
const mockClient = {
  find: vi.fn(),
  countDocuments: vi.fn(),
  create: vi.fn(),
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  findOneAndDelete: vi.fn(),
}
const mockLocation = { deleteMany: vi.fn() }

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown) => unknown) =>
    handler(req, FAKE_TENANT),
}))
vi.mock("@/models/Client", () => ({ default: mockClient }))
vi.mock("@/models/Location", () => ({ default: mockLocation }))

const adminClientsModule = await import("@/app/api/admin/clients/route")
const adminClientsByIdModule = await import("@/app/api/admin/clients/[id]/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/admin/clients", () => {
  it("lists clients scoped to the tenant", async () => {
    mockClient.find.mockReturnValue(mockQuery([{ _id: "c1", name: "Client A" }]))
    mockClient.countDocuments.mockResolvedValue(1)

    const { GET } = adminClientsModule
    const response = await GET(jsonRequest("http://localhost/api/admin/clients", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.clients).toHaveLength(1)
    expect(mockClient.find).toHaveBeenCalledWith(expect.objectContaining({ tenantId: FAKE_TENANT._id }))
  })
})

describe("POST /api/admin/clients", () => {
  it("creates a client when name and email are provided", async () => {
    mockClient.findOne.mockResolvedValue(null)
    mockClient.create.mockResolvedValue({ _id: "c1", name: "Client A", email: "a@test.com" })

    const { POST } = adminClientsModule
    const response = await POST(jsonRequest("http://localhost/api/admin/clients", { name: "Client A", email: "a@test.com" }))
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.name).toBe("Client A")
    expect(mockClient.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: FAKE_TENANT._id, status: "active" }))
  })

  it("creates a client with only a name, no email required", async () => {
    mockClient.create.mockResolvedValue({ _id: "c1", name: "Client A" })

    const { POST } = adminClientsModule
    const response = await POST(jsonRequest("http://localhost/api/admin/clients", { name: "Client A" }))
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.name).toBe("Client A")
    expect(mockClient.findOne).toHaveBeenCalledTimes(1)
    expect(mockClient.findOne).toHaveBeenCalledWith({ tenantId: FAKE_TENANT._id, name: "Client A" })
    expect(mockClient.create).toHaveBeenCalledWith(expect.objectContaining({ name: "Client A", email: undefined }))
  })

  it("rejects a client without a name", async () => {
    const { POST } = adminClientsModule
    const response = await POST(jsonRequest("http://localhost/api/admin/clients", { email: "a@test.com" }))

    expect(response.status).toBe(400)
    expect(mockClient.create).not.toHaveBeenCalled()
  })

  it("rejects a duplicate email within the same tenant", async () => {
    mockClient.findOne.mockResolvedValue({ _id: "existing" })

    const { POST } = adminClientsModule
    const response = await POST(jsonRequest("http://localhost/api/admin/clients", { name: "Client A", email: "a@test.com" }))

    expect(response.status).toBe(400)
    expect(mockClient.create).not.toHaveBeenCalled()
  })
})

describe("DELETE /api/admin/clients/[id]", () => {
  it("deletes the client and cascades to its locations", async () => {
    mockClient.findOneAndDelete.mockResolvedValue({ _id: "c1" })
    mockLocation.deleteMany.mockResolvedValue({ deletedCount: 2 })

    const { DELETE } = adminClientsByIdModule
    const response = await DELETE(jsonRequest("http://localhost/api/admin/clients/c1", undefined, "DELETE"), {
      params: Promise.resolve({ id: "c1" }),
    })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
    expect(mockLocation.deleteMany).toHaveBeenCalledWith({ clientId: "c1", tenantId: FAKE_TENANT._id })
  })

  it("returns 404 when the client does not exist in the tenant", async () => {
    mockClient.findOneAndDelete.mockResolvedValue(null)

    const { DELETE } = adminClientsByIdModule
    const response = await DELETE(jsonRequest("http://localhost/api/admin/clients/missing", undefined, "DELETE"), {
      params: Promise.resolve({ id: "missing" }),
    })

    expect(response.status).toBe(404)
  })
})

describe("PUT /api/admin/clients/[id]", () => {
  it("updates the client scoped to the tenant", async () => {
    mockClient.findOneAndUpdate.mockResolvedValue({ _id: "c1", name: "Novo Nome", status: "inactive" })

    const { PUT } = adminClientsByIdModule
    const response = await PUT(
      jsonRequest(
        "http://localhost/api/admin/clients/c1",
        { name: "Novo Nome", status: "inactive", email: "a@b.co" },
        "PUT"
      ),
      { params: Promise.resolve({ id: "c1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.name).toBe("Novo Nome")
    expect(mockClient.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: "c1", tenantId: FAKE_TENANT._id },
      expect.objectContaining({ name: "Novo Nome", status: "inactive" }),
      { new: true, runValidators: true }
    )
  })

  it("returns 404 when the client is not in the tenant", async () => {
    mockClient.findOneAndUpdate.mockResolvedValue(null)

    const { PUT } = adminClientsByIdModule
    const response = await PUT(jsonRequest("http://localhost/api/admin/clients/other", { name: "X" }, "PUT"), {
      params: Promise.resolve({ id: "other" }),
    })

    expect(response.status).toBe(404)
  })
})
