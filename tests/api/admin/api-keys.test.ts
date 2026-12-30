import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, FAKE_USER, jsonRequest } from "../../helpers/tenant"

const mockConnectDB = vi.fn()
const mockApiKeyModel = {
  create: vi.fn(),
  findOne: vi.fn(),
  find: vi.fn(),
  deleteOne: vi.fn(),
  updateOne: vi.fn(),
}
const mockLogAction = vi.fn().mockResolvedValue(undefined)

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/models/ApiKey", () => ({ default: mockApiKeyModel }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_TENANT, FAKE_USER),
}))

const adminApiKeysModule = await import("@/app/api/admin/api-keys/route")
const adminApiKeysByIdModule = await import("@/app/api/admin/api-keys/[id]/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/admin/api-keys", () => {
  it("lists keys for the current tenant without exposing hashed keys", async () => {
    mockApiKeyModel.find.mockReturnValue({
      select: () => ({
        sort: () => ({
          lean: async () => [
            { _id: "k1", prefix: "sf_live_abc12345", label: "CI key", createdAt: new Date("2026-01-01") },
          ],
        }),
      }),
    })

    const { GET } = adminApiKeysModule
    const response = await GET(jsonRequest("http://localhost/api/admin/api-keys", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.apiKeys).toHaveLength(1)
    expect(body.apiKeys[0].prefix).toBe("sf_live_abc12345")
    expect(JSON.stringify(body)).not.toContain("hashedKey")
  })
})

describe("POST /api/admin/api-keys", () => {
  it("creates a key and returns the full key exactly once", async () => {
    mockApiKeyModel.create.mockResolvedValue({ _id: "k1" })

    const { POST } = adminApiKeysModule
    const response = await POST(jsonRequest("http://localhost/api/admin/api-keys", { label: "Integration" }))
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.key).toMatch(/^sf_live_.{8}_[0-9a-f]{64}$/)
    expect(mockApiKeyModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: FAKE_TENANT._id, label: "Integration" })
    )
    expect(mockLogAction).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: FAKE_TENANT._id, userId: FAKE_USER.id, action: "api_key_created" })
    )

    const stored = mockApiKeyModel.create.mock.calls[0][0]
    expect(stored.hashedKey).not.toBe(body.key)
  })

  it("rejects a missing or empty label", async () => {
    const { POST } = adminApiKeysModule
    const response = await POST(jsonRequest("http://localhost/api/admin/api-keys", {}))

    expect(response.status).toBe(400)
    expect(mockApiKeyModel.create).not.toHaveBeenCalled()
  })
})

describe("DELETE /api/admin/api-keys/[id]", () => {
  it("revokes a key scoped to the current tenant", async () => {
    mockApiKeyModel.deleteOne.mockResolvedValue({ deletedCount: 1 })

    const { DELETE } = adminApiKeysByIdModule
    const response = await DELETE(
      jsonRequest("http://localhost/api/admin/api-keys/k1", undefined, "DELETE"),
      { params: Promise.resolve({ id: "k1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
    expect(mockApiKeyModel.deleteOne).toHaveBeenCalledWith({ _id: "k1", tenantId: FAKE_TENANT._id })
  })

  it("returns 404 when the key does not exist for the tenant", async () => {
    mockApiKeyModel.deleteOne.mockResolvedValue({ deletedCount: 0 })

    const { DELETE } = adminApiKeysByIdModule
    const response = await DELETE(
      jsonRequest("http://localhost/api/admin/api-keys/nope", undefined, "DELETE"),
      { params: Promise.resolve({ id: "nope" }) }
    )

    expect(response.status).toBe(404)
  })
})
