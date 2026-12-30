import { describe, it, expect, vi, beforeEach } from "vitest"

import { jsonRequest } from "../../helpers/tenant"

const mockAuth = vi.fn()
const mockConnectDB = vi.fn()
const mockUser = { findByIdAndUpdate: vi.fn() }

vi.mock("@/lib/auth", () => ({ auth: mockAuth }))
vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/models/User", () => ({ default: mockUser }))

const userSwitchTenantModule = await import("@/app/api/user/switch-tenant/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/user/switch-tenant (FR-033/FR-034)", () => {
  it("switches the active tenant when the user belongs to it", async () => {
    mockAuth.mockResolvedValue({
      user: { id: "user-1", roles: [{ tenantId: "tenant-1", role: "provider" }, { tenantId: "tenant-2", role: "provider" }] },
    })
    mockUser.findByIdAndUpdate.mockResolvedValue({})

    const { POST } = userSwitchTenantModule
    const response = await POST(jsonRequest("http://localhost/api/user/switch-tenant", { tenantId: "tenant-2" }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.activeTenant).toBe("tenant-2")
    expect(mockUser.findByIdAndUpdate).toHaveBeenCalledWith("user-1", { activeTenant: "tenant-2" })
  })

  it("rejects switching to a tenant the user does not belong to", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1", roles: [{ tenantId: "tenant-1", role: "provider" }] } })

    const { POST } = userSwitchTenantModule
    const response = await POST(jsonRequest("http://localhost/api/user/switch-tenant", { tenantId: "tenant-99" }))

    expect(response.status).toBe(403)
    expect(mockUser.findByIdAndUpdate).not.toHaveBeenCalled()
  })

  it("rejects unauthenticated requests", async () => {
    mockAuth.mockResolvedValue(null)

    const { POST } = userSwitchTenantModule
    const response = await POST(jsonRequest("http://localhost/api/user/switch-tenant", { tenantId: "tenant-1" }))

    expect(response.status).toBe(401)
  })
})
