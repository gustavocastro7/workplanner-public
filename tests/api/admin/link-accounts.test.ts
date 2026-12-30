import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"

const mockConnectDB = vi.fn()
const mockProvider = { findOne: vi.fn() }
const mockLocation = { findOne: vi.fn() }
const mockLinkUserToTenant = vi.fn()

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown) => unknown) =>
    handler(req, FAKE_TENANT),
}))
vi.mock("@/models/Provider", () => ({ Provider: mockProvider }))
vi.mock("@/models/Location", () => ({ default: mockLocation }))
vi.mock("@/lib/user-linking", () => ({ linkUserToTenant: mockLinkUserToTenant }))

const adminProvidersByIdLinkUserModule = await import("@/app/api/admin/providers/[id]/link-user/route")
const adminLocationsByIdLinkOwnerModule = await import("@/app/api/admin/locations/[id]/link-owner/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/admin/providers/[id]/link-user", () => {
  it("links the created/existing user and sets Provider.userId", async () => {
    const provider = { _id: "p1", name: "Provider One", userId: undefined, save: vi.fn().mockResolvedValue(undefined) }
    mockProvider.findOne.mockResolvedValue(provider)
    mockLinkUserToTenant.mockResolvedValue({ user: { _id: "user-1" }, created: true })

    const { POST } = adminProvidersByIdLinkUserModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/providers/p1/link-user", {
        email: "p@test.com",
        password: "secret123",
      }),
      { params: Promise.resolve({ id: "p1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.created).toBe(true)
    expect(provider.userId).toBe("user-1")
    expect(provider.save).toHaveBeenCalled()
  })

  it("returns 404 when the provider does not exist", async () => {
    mockProvider.findOne.mockResolvedValue(null)

    const { POST } = adminProvidersByIdLinkUserModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/providers/missing/link-user", { email: "p@test.com" }),
      { params: Promise.resolve({ id: "missing" }) }
    )

    expect(response.status).toBe(404)
  })

  it("rejects a missing email", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "p1", name: "Provider One" })

    const { POST } = adminProvidersByIdLinkUserModule
    const response = await POST(jsonRequest("http://localhost/api/admin/providers/p1/link-user", {}), {
      params: Promise.resolve({ id: "p1" }),
    })

    expect(response.status).toBe(400)
    expect(mockLinkUserToTenant).not.toHaveBeenCalled()
  })
})

describe("POST /api/admin/locations/[id]/link-owner", () => {
  it("links the created/existing user and sets Location.ownerUserId", async () => {
    // ownerUserId is declared because the route assigns it and the assertion
    // below reads it back; without it the literal's inferred type has no such
    // property.
    const location: { _id: string; ownerUserId?: string; save: ReturnType<typeof vi.fn> } = {
      _id: "l1",
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockLocation.findOne.mockResolvedValue(location)
    mockLinkUserToTenant.mockResolvedValue({ user: { _id: "user-2" }, created: false })

    const { POST } = adminLocationsByIdLinkOwnerModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/locations/l1/link-owner", {
        name: "Owner",
        email: "o@test.com",
      }),
      { params: Promise.resolve({ id: "l1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.created).toBe(false)
    expect(location.ownerUserId).toBe("user-2")
  })

  it("returns 404 when the location does not exist", async () => {
    mockLocation.findOne.mockResolvedValue(null)

    const { POST } = adminLocationsByIdLinkOwnerModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/locations/missing/link-owner", { name: "Owner", email: "o@test.com" }),
      { params: Promise.resolve({ id: "missing" }) }
    )

    expect(response.status).toBe(404)
  })
})
