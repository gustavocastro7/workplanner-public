import { describe, it, expect, vi, beforeEach } from "vitest"
import { mockQuery } from "../helpers/mongoose"

const mockFindById = vi.fn()
const mockRequestPasswordReset = vi.fn()
const mockSave = vi.fn().mockResolvedValue(undefined)
const mockLogAction = vi.fn()
const mockSendInviteEmail = vi.fn().mockResolvedValue(true)

vi.mock("@/models/User", () => {
  function MockUser(this: Record<string, unknown>, data: Record<string, unknown>) {
    Object.assign(this, data)
    this.save = mockSave
  }
  ;(MockUser as unknown as { findById: typeof mockFindById }).findById = mockFindById
  return { default: MockUser }
})
vi.mock("@/lib/invitations", () => ({
  createInviteToken: vi.fn(() => ({
    token: "test-token",
    hash: "a".repeat(64),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  })),
  sendInviteEmail: mockSendInviteEmail,
}))
vi.mock("@/lib/email", () => ({ sendTrackedEmail: vi.fn().mockResolvedValue({ status: "sent" }) }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))
vi.mock("@/lib/password-reset", () => ({ requestPasswordReset: mockRequestPasswordReset }))

const memberships = await import("@/lib/memberships")

const TENANT = { _id: "tenant-1", name: "Acme" }

beforeEach(() => {
  vi.clearAllMocks()
  mockSendInviteEmail.mockResolvedValue(true)
})

describe("updateMembership", () => {
  it("updates global name/phone and the membership role", async () => {
    const user = memberUser()
    mockFindById.mockResolvedValue(user)

    const result = await memberships.updateMembership({
      tenantId: "tenant-1",
      userId: "user-1",
      actorId: "admin-1",
      isSelf: false,
      changes: { name: "Ana Maria", phone: "1199", role: "admin" },
    })

    expect(result.membership.role).toBe("admin")
    expect(user.name).toBe("Ana Maria")
    expect(user.phone).toBe("1199")
    expect(user.save).toHaveBeenCalled()
  })

  it("blocks a self role/status change", async () => {
    mockFindById.mockResolvedValue(memberUser())

    await expect(
      memberships.updateMembership({
        tenantId: "tenant-1",
        userId: "user-1",
        actorId: "user-1",
        isSelf: true,
        changes: { role: "admin" },
      })
    ).rejects.toMatchObject({ status: 403 })
  })

  it("blocks demoting the last active admin", async () => {
    mockFindById.mockResolvedValue(
      memberUser({ tenants: [{ tenantId: "tenant-1", role: "admin", status: "active" }] })
    )

    await expect(
      memberships.updateMembership({
        tenantId: "tenant-1",
        userId: "user-1",
        actorId: "master-1",
        isSelf: false,
        changes: { role: "provider" },
      })
    ).rejects.toMatchObject({ status: 409 })
  })

  it("does not allow activating an invited membership without the invite", async () => {
    mockFindById.mockResolvedValue(
      memberUser({ tenants: [{ tenantId: "tenant-1", role: "provider", status: "invited" }] })
    )

    await expect(
      memberships.updateMembership({
        tenantId: "tenant-1",
        userId: "user-1",
        actorId: "admin-1",
        isSelf: false,
        changes: { status: "active" },
      })
    ).rejects.toMatchObject({ status: 409 })
  })
})

describe("removeMembership", () => {
  it("removes the membership and moves activeTenant to the next active workspace", async () => {
    const user = memberUser({
      tenants: [
        { tenantId: "tenant-1", role: "provider", status: "active" },
        { tenantId: "tenant-2", role: "admin", status: "active" },
      ],
    })
    mockFindById.mockResolvedValue(user)

    await memberships.removeMembership({ tenantId: "tenant-1", userId: "user-1", actorId: "admin-1", isSelf: false })

    expect(user.tenants).toHaveLength(1)
    expect(user.activeTenant).toBe("tenant-2")
    expect(user.save).toHaveBeenCalled()
  })

  it("blocks removing yourself", async () => {
    mockFindById.mockResolvedValue(memberUser())

    await expect(
      memberships.removeMembership({ tenantId: "tenant-1", userId: "user-1", actorId: "user-1", isSelf: true })
    ).rejects.toMatchObject({ status: 403 })
  })

  it("blocks removing the last active admin", async () => {
    mockFindById.mockResolvedValue(
      memberUser({ tenants: [{ tenantId: "tenant-1", role: "admin", status: "active" }] })
    )

    await expect(
      memberships.removeMembership({ tenantId: "tenant-1", userId: "user-1", actorId: "master-1", isSelf: false })
    ).rejects.toMatchObject({ status: 409 })
  })
})

describe("resendInvitation", () => {
  it("rotates the token of an invited membership", async () => {
    const user = memberUser({
      tenants: [{ tenantId: "tenant-1", role: "provider", status: "invited", inviteTokenHash: "old" }],
    })
    mockFindById.mockResolvedValue(user)

    const result = await memberships.resendInvitation({
      tenantId: "tenant-1",
      userId: "user-1",
      actorId: "admin-1",
      tenantName: "Acme",
      appBaseUrl: "https://app.test",
    })

    expect(user.tenants[0].inviteTokenHash).not.toBe("old")
    expect(user.tenants[0].inviteTokenHash).toHaveLength(64)
    expect(result.inviteExpiresAt).toEqual(expect.any(String))
  })

  it("rejects resending an active membership", async () => {
    mockFindById.mockResolvedValue(memberUser())

    await expect(
      memberships.resendInvitation({
        tenantId: "tenant-1",
        userId: "user-1",
        actorId: "admin-1",
        tenantName: "Acme",
        appBaseUrl: "https://app.test",
      })
    ).rejects.toMatchObject({ status: 409 })
  })
})

describe("resetMemberPassword", () => {
  it("resets only an active membership that already has a password", async () => {
    mockFindById.mockReturnValue(mockQuery(memberUser()))
    mockRequestPasswordReset.mockResolvedValue({ emailSent: true })

    const result = await memberships.resetMemberPassword({
      tenantId: "tenant-1",
      userId: "user-1",
      actorId: "admin-1",
      appBaseUrl: "https://app.test",
    })

    expect(result).toEqual({ emailSent: true })
    expect(mockRequestPasswordReset).toHaveBeenCalledWith("ana@test.com", "https://app.test")
  })

  it("rejects a membership without a password", async () => {
    mockFindById.mockReturnValue(mockQuery(memberUser({ password: undefined })))

    await expect(
      memberships.resetMemberPassword({
        tenantId: "tenant-1",
        userId: "user-1",
        actorId: "admin-1",
        appBaseUrl: "https://app.test",
      })
    ).rejects.toMatchObject({ status: 409 })
  })
})

function memberUser(overrides: Record<string, unknown> = {}) {
  return {
    _id: "user-1",
    name: "Ana",
    email: "ana@test.com",
    phone: undefined,
    password: "hash",
    isActive: true,
    activeTenant: "tenant-1",
    tenants: [{ tenantId: "tenant-1", role: "provider", status: "active", joinedAt: new Date() }],
    save: mockSave,
    ...overrides,
  }
}