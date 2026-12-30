import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, FAKE_USER, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockConnectDB = vi.fn()
const mockProvider = {
  find: vi.fn(),
  countDocuments: vi.fn(),
  create: vi.fn(),
  findOne: vi.fn(),
  findOneAndDelete: vi.fn(),
}
const mockServiceFact = { updateMany: vi.fn() }

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
const mockLogAction = vi.fn().mockResolvedValue(undefined)

vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_TENANT, FAKE_USER),
}))
vi.mock("@/models/Provider", () => ({ Provider: mockProvider }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))
vi.mock("@/models/ServiceFact", () => ({ default: mockServiceFact }))

const adminProvidersModule = await import("@/app/api/admin/providers/route")
const adminProvidersByIdModule = await import("@/app/api/admin/providers/[id]/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/admin/providers", () => {
  it("lists providers scoped to the tenant", async () => {
    mockProvider.find.mockReturnValue(mockQuery([{ _id: "p1", name: "Provider A" }]))
    mockProvider.countDocuments.mockResolvedValue(1)

    const { GET } = adminProvidersModule
    const response = await GET(jsonRequest("http://localhost/api/admin/providers", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.providers).toHaveLength(1)
    expect(mockProvider.find).toHaveBeenCalledWith(expect.objectContaining({ tenantId: FAKE_TENANT._id }))
  })
})

describe("POST /api/admin/providers", () => {
  it("creates an active provider when a name is provided", async () => {
    mockProvider.create.mockResolvedValue({ _id: "p1", name: "Provider A", isActive: true })

    const { POST } = adminProvidersModule
    const response = await POST(jsonRequest("http://localhost/api/admin/providers", { name: "Provider A" }))
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.name).toBe("Provider A")
    expect(mockProvider.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: FAKE_TENANT._id, isActive: true }))
  })

  it("rejects a provider without a name", async () => {
    const { POST } = adminProvidersModule
    const response = await POST(jsonRequest("http://localhost/api/admin/providers", {}))

    expect(response.status).toBe(400)
    expect(mockProvider.create).not.toHaveBeenCalled()
  })
})

describe("PUT /api/admin/providers/[id] (FR-031 deactivation cascade)", () => {
  it("unlinks future, non-terminal appointments when a provider is deactivated", async () => {
    const existing = {
      isActive: true,
      set: vi.fn(),
      save: vi.fn().mockResolvedValue(undefined),
      toObject: () => ({ _id: "p1", name: "Provider A", isActive: false }),
    }
    mockProvider.findOne.mockResolvedValue(existing)
    mockServiceFact.updateMany.mockResolvedValue({ modifiedCount: 3 })

    const { PUT } = adminProvidersByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/providers/p1", { name: "Provider A", isActive: false }, "PUT"),
      { params: Promise.resolve({ id: "p1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.unlinkedAppointments).toBe(3)
    expect(mockServiceFact.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: FAKE_TENANT._id,
        providerId: "p1",
        status: { $nin: ["executed", "canceled"] },
      }),
      { $unset: { providerId: "", providerSnapshot: "" } }
    )
    // D-012: the deactivation and how many appointments it orphaned.
    expect(mockLogAction).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: FAKE_TENANT._id,
        userId: FAKE_USER.id,
        action: "deactivated",
        entity: "Provider",
        newData: { isActive: false, unlinkedAppointments: 3 },
      })
    )
  })

  it("does not touch appointments when the provider stays active", async () => {
    const existing = {
      isActive: true,
      set: vi.fn(),
      save: vi.fn().mockResolvedValue(undefined),
      toObject: () => ({ _id: "p1", name: "Provider A", isActive: true }),
    }
    mockProvider.findOne.mockResolvedValue(existing)

    const { PUT } = adminProvidersByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/providers/p1", { name: "Provider A", isActive: true }, "PUT"),
      { params: Promise.resolve({ id: "p1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.unlinkedAppointments).toBe(0)
    expect(mockServiceFact.updateMany).not.toHaveBeenCalled()
    // A plain edit is not a deactivation and must not be logged as one.
    expect(mockLogAction).not.toHaveBeenCalled()
  })

  it("returns 404 when the provider does not exist in the tenant", async () => {
    mockProvider.findOne.mockResolvedValue(null)

    const { PUT } = adminProvidersByIdModule
    const response = await PUT(jsonRequest("http://localhost/api/admin/providers/missing", { isActive: false }, "PUT"), {
      params: Promise.resolve({ id: "missing" }),
    })

    expect(response.status).toBe(404)
  })
})

describe("DELETE /api/admin/providers/[id]", () => {
  it("deletes the provider and unlinks its future appointments", async () => {
    mockProvider.findOneAndDelete.mockResolvedValue({ _id: "p1" })
    mockServiceFact.updateMany.mockResolvedValue({ modifiedCount: 1 })

    const { DELETE } = adminProvidersByIdModule
    const response = await DELETE(jsonRequest("http://localhost/api/admin/providers/p1", undefined, "DELETE"), {
      params: Promise.resolve({ id: "p1" }),
    })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.unlinkedAppointments).toBe(1)
  })
})
