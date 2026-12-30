import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockConnectDB = vi.fn()
const mockCategory = {
  find: vi.fn(),
  findOne: vi.fn(),
  create: vi.fn(),
}

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown) => unknown) =>
    handler(req, FAKE_TENANT),
}))
vi.mock("@/models/Category", () => ({ default: mockCategory }))

const adminCategoriesModule = await import("@/app/api/admin/categories/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/admin/categories", () => {
  it("lists categories for the tenant", async () => {
    mockCategory.find.mockReturnValue(mockQuery([{ _id: "c1", name: "Jardinagem" }]))

    const { GET } = adminCategoriesModule
    const response = await GET(jsonRequest("http://localhost/api/admin/categories", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.categories).toHaveLength(1)
    expect(mockCategory.find).toHaveBeenCalledWith({ tenantId: FAKE_TENANT._id })
  })
})

describe("POST /api/admin/categories", () => {
  it("creates a category when the name is new", async () => {
    mockCategory.findOne.mockResolvedValue(null)
    mockCategory.create.mockResolvedValue({ _id: "c1", name: "Jardinagem" })

    const { POST } = adminCategoriesModule
    const response = await POST(jsonRequest("http://localhost/api/admin/categories", { name: "Jardinagem" }))
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.name).toBe("Jardinagem")
    expect(mockCategory.create).toHaveBeenCalledWith({ tenantId: FAKE_TENANT._id, name: "Jardinagem" })
  })

  it("rejects a category without a name", async () => {
    const { POST } = adminCategoriesModule
    const response = await POST(jsonRequest("http://localhost/api/admin/categories", {}))

    expect(response.status).toBe(400)
    expect(mockCategory.create).not.toHaveBeenCalled()
  })

  it("rejects a duplicate category name", async () => {
    mockCategory.findOne.mockResolvedValue({ _id: "c1", name: "Jardinagem" })

    const { POST } = adminCategoriesModule
    const response = await POST(jsonRequest("http://localhost/api/admin/categories", { name: "Jardinagem" }))

    expect(response.status).toBe(409)
    expect(mockCategory.create).not.toHaveBeenCalled()
  })
})
