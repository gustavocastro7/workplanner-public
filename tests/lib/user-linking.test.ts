import { describe, it, expect, vi, beforeEach } from "vitest"

const mockFindOne = vi.fn()
const mockSave = vi.fn()

vi.mock("@/models/User", () => {
  function MockUser(this: Record<string, unknown>, data: Record<string, unknown>) {
    Object.assign(this, data)
    this.save = mockSave
    // Default to active unless overridden
    if (data.isActive !== false) this.isActive = true
  }
  ;(MockUser as unknown as { findOne: typeof mockFindOne }).findOne = mockFindOne
  return { default: MockUser }
})

const userLinkingModule = await import("@/lib/user-linking")

beforeEach(() => {
  vi.clearAllMocks()
  mockSave.mockImplementation(function (this: Record<string, unknown>) {
    return Promise.resolve(this)
  })
})

describe("linkUserToTenant (FR-025/FR-033/FR-034)", () => {
  it("attaches the role to an existing user's tenants without duplicating it", async () => {
    const existing = {
      _id: "user-1",
      isActive: true,
      tenants: [{ tenantId: { toString: () => "tenant-1" }, role: "admin" }],
      activeTenant: "tenant-1",
      save: mockSave,
    }
    mockFindOne.mockResolvedValue(existing)

    const { linkUserToTenant } = userLinkingModule
    const result = await linkUserToTenant({ tenantId: "tenant-2", role: "provider", email: "a@test.com" })

    expect(result.created).toBe(false)
    expect(existing.tenants).toHaveLength(2)
    expect(mockSave).toHaveBeenCalled()
  })

  it("does not duplicate an already-linked tenant+role pair", async () => {
    const existing = {
      _id: "user-1",
      isActive: true,
      tenants: [{ tenantId: { toString: () => "tenant-1" }, role: "provider" }],
      activeTenant: "tenant-1",
      save: mockSave,
    }
    mockFindOne.mockResolvedValue(existing)

    const { linkUserToTenant } = userLinkingModule
    await linkUserToTenant({ tenantId: "tenant-1", role: "provider", email: "a@test.com" })

    expect(existing.tenants).toHaveLength(1)
  })

  it("creates a new user when none exists and name+password are given", async () => {
    mockFindOne.mockResolvedValue(null)

    const { linkUserToTenant } = userLinkingModule
    const result = await linkUserToTenant({
      tenantId: "tenant-1",
      role: "owner",
      name: "New Owner",
      email: "new@test.com",
      password: "secret123",
    })

    expect(result.created).toBe(true)
    expect(mockSave).toHaveBeenCalled()
  })

  it("throws when creating a new user without a password", async () => {
    mockFindOne.mockResolvedValue(null)

    const { linkUserToTenant } = userLinkingModule
    await expect(
      linkUserToTenant({ tenantId: "tenant-1", role: "provider", name: "New Provider", email: "new@test.com" })
    ).rejects.toThrow(/password/)
  })
})
