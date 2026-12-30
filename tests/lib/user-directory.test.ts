import { describe, it, expect, vi, beforeEach } from "vitest"
import { mockQuery } from "../helpers/mongoose"

const mockUser = { find: vi.fn(), countDocuments: vi.fn(), findById: vi.fn() }
const mockTenant = { find: vi.fn() }
const mockProvider = { find: vi.fn() }
const mockLocation = { find: vi.fn() }
const mockRequestPasswordReset = vi.fn()
const mockLogAction = vi.fn()

vi.mock("@/models/User", () => ({ default: mockUser }))
vi.mock("@/models/Tenant", () => ({ default: mockTenant }))
vi.mock("@/models/Provider", () => ({ Provider: mockProvider }))
vi.mock("@/models/Location", () => ({ default: mockLocation }))
vi.mock("@/lib/password-reset", () => ({ requestPasswordReset: mockRequestPasswordReset }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))

const directory = await import("@/lib/user-directory")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("listGlobalUsers", () => {
  it("returns one row per user with every tenant membership", async () => {
    mockUser.find.mockReturnValue(
      mockQuery([
        {
          _id: "user-1",
          name: "Ana",
          email: "ana@test.com",
          isActive: true,
          createdAt: new Date("2026-01-01"),
          tenants: [
            { tenantId: "tenant-1", role: "admin", status: "active", joinedAt: new Date("2026-01-02") },
            { tenantId: "tenant-2", role: "provider", status: "invited" },
          ],
        },
      ])
    )
    mockUser.countDocuments.mockResolvedValue(1)
    mockTenant.find.mockReturnValue(
      mockQuery([
        { _id: "tenant-1", name: "Acme" },
        { _id: "tenant-2", name: "Beta" },
      ])
    )
    mockProvider.find.mockReturnValue(mockQuery([{ _id: "p1", name: "Ana Provider", tenantId: "tenant-1", userId: "user-1" }]))
    mockLocation.find.mockReturnValue(mockQuery([]))

    const result = await directory.listGlobalUsers({ search: "ana", page: 1, limit: 20 })

    expect(result.users).toHaveLength(1)
    expect(result.users[0].memberships).toEqual([
      expect.objectContaining({ tenantName: "Acme", role: "admin", status: "active" }),
      expect.objectContaining({ tenantName: "Beta", role: "provider", status: "invited" }),
    ])
    expect(result.users[0].memberships[0].linkedEntities).toEqual([
      { type: "provider", id: "p1", name: "Ana Provider" },
    ])
    expect(JSON.stringify(result)).not.toContain("inviteTokenHash")
  })
})

describe("updateGlobalUser", () => {
  it("deactivates another account and audits it", async () => {
    const user = {
      _id: "user-2",
      name: "Ana",
      email: "ana@test.com",
      isActive: true,
      tenants: [],
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockUser.findById.mockResolvedValue(user)

    const result = await directory.updateGlobalUser({
      userId: "user-2",
      actorId: "master-1",
      changes: { isActive: false },
    })

    expect(user.isActive).toBe(false)
    expect(result.user.isActive).toBe(false)
    expect(mockLogAction).toHaveBeenCalledWith(expect.objectContaining({ action: "account_deactivated" }))
  })

  it("blocks the master from deactivating their own account", async () => {
    mockUser.findById.mockResolvedValue({ _id: "master-1", isActive: true, tenants: [], save: vi.fn() })

    await expect(
      directory.updateGlobalUser({ userId: "master-1", actorId: "master-1", changes: { isActive: false } })
    ).rejects.toMatchObject({ status: 409 })
  })
})

describe("resetGlobalUserPassword", () => {
  it("rejects an inactive account", async () => {
    mockUser.findById.mockReturnValue(mockQuery({ _id: "user-2", isActive: false, password: "hash" }))

    await expect(
      directory.resetGlobalUserPassword({ userId: "user-2", actorId: "master-1", appBaseUrl: "https://app.test" })
    ).rejects.toMatchObject({ status: 409 })
  })
})