import { describe, it, expect, vi, beforeEach } from "vitest"
import { mockQuery } from "../helpers/mongoose"

const mockFindOne = vi.fn()
const mockSendTrackedEmail = vi.fn()
const mockLogAction = vi.fn()

vi.mock("@/models/User", () => ({ default: { findOne: mockFindOne } }))
vi.mock("@/lib/email", () => ({ sendTrackedEmail: mockSendTrackedEmail }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))

const invitations = await import("@/lib/invitations")

beforeEach(() => {
  vi.clearAllMocks()
  mockSendTrackedEmail.mockResolvedValue({ status: "sent" })
})

function invitationUser(overrides: Record<string, unknown> = {}) {
  return {
    _id: "user-1",
    name: "Ana",
    email: "ana@test.com",
    isActive: true,
    password: undefined as string | undefined,
    activeTenant: undefined,
    tenants: [
      {
        tenantId: "tenant-1",
        role: "provider",
        status: "invited",
        invitedAt: new Date(),
        inviteTokenHash: undefined as string | undefined,
        inviteExpiresAt: new Date(Date.now() + 60_000),
      },
    ],
    save: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe("invitation tokens", () => {
  it("generates 32 random bytes, stores only the hash, and expires in 7 days", () => {
    const now = new Date("2026-10-29T12:00:00Z")
    const invite = invitations.createInviteToken(now)

    expect(invite.token).toHaveLength(64)
    expect(invite.hash).toHaveLength(64)
    expect(invite.hash).not.toBe(invite.token)
    expect(invite.expiresAt.getTime() - now.getTime()).toBe(invitations.INVITE_TTL_MS)
  })

  it("builds the public acceptance URL", () => {
    expect(invitations.buildInviteUrl("https://app.test", "abc")).toBe(
      "https://app.test/auth/accept-invite?token=abc"
    )
  })
})

describe("sendInviteEmail", () => {
  it("logs an invite e-mail and reports delivery", async () => {
    const emailSent = await invitations.sendInviteEmail({
      user: { name: "Ana", email: "ana@test.com" },
      tenant: { _id: "tenant-1", name: "Acme" },
      token: "abc",
      role: "provider",
      invitedByName: "Admin",
      appBaseUrl: "https://app.test",
    })

    expect(emailSent).toBe(true)
    expect(mockSendTrackedEmail).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1", to: "ana@test.com", type: "invite" })
    )
  })
})

describe("acceptInvitation", () => {
  it("activates only the matching membership, sets joinedAt, and clears the token", async () => {
    const token = "a".repeat(64)
    const hash = invitations.hashInviteToken(token)
    const membership = {
      tenantId: "tenant-1",
      role: "provider",
      status: "invited",
      inviteTokenHash: hash,
      inviteExpiresAt: new Date(Date.now() + 60_000),
    }
    const user = invitationUser({ tenants: [membership] })
    mockFindOne.mockReturnValue(mockQuery(user))

    const result = await invitations.acceptInvitation(token, { name: "Ana Maria", password: "12345678" })

    expect(result.tenantId).toBe("tenant-1")
    expect(user.tenants[0].status).toBe("active")
    expect(user.tenants[0].inviteTokenHash).toBeUndefined()
    expect(user.tenants[0].joinedAt).toBeInstanceOf(Date)
    expect(user.password).toBe("12345678")
    expect(user.name).toBe("Ana Maria")
    expect(user.save).toHaveBeenCalled()
    expect(mockLogAction).toHaveBeenCalledWith(expect.objectContaining({ action: "invite_accepted" }))
  })

  it("requires a password with at least 8 characters when the account has none", async () => {
    const token = "b".repeat(64)
    const hash = invitations.hashInviteToken(token)
    mockFindOne.mockReturnValue(
      mockQuery(
        invitationUser({
          tenants: [{ tenantId: "tenant-1", role: "admin", status: "invited", inviteTokenHash: hash, inviteExpiresAt: new Date(Date.now() + 60_000) }],
        })
      )
    )

    await expect(invitations.acceptInvitation(token, { password: "short" })).rejects.toMatchObject({ status: 400 })
  })

  it("ignores a supplied password when the account already has one", async () => {
    const token = "c".repeat(64)
    const hash = invitations.hashInviteToken(token)
    const user = invitationUser({
      password: "existing-hash",
      tenants: [{ tenantId: "tenant-1", role: "admin", status: "invited", inviteTokenHash: hash, inviteExpiresAt: new Date(Date.now() + 60_000) }],
    })
    mockFindOne.mockReturnValue(mockQuery(user))

    await invitations.acceptInvitation(token, { password: "new-password" })

    expect(user.password).toBe("existing-hash")
  })

  it("rejects an invitation for a globally deactivated account", async () => {
    const token = "e".repeat(64)
    const hash = invitations.hashInviteToken(token)
    mockFindOne.mockReturnValue(
      mockQuery(
        invitationUser({
          isActive: false,
          tenants: [
            {
              tenantId: "tenant-1",
              role: "admin",
              status: "invited",
              inviteTokenHash: hash,
              inviteExpiresAt: new Date(Date.now() + 60_000),
            },
          ],
        })
      )
    )

    await expect(invitations.acceptInvitation(token, { password: "12345678" })).rejects.toMatchObject({
      status: 403,
    })
  })

  it("rejects an unknown or expired token", async () => {
    mockFindOne.mockReturnValue(mockQuery(null))

    await expect(invitations.acceptInvitation("d".repeat(64), { password: "12345678" })).rejects.toMatchObject({
      status: 400,
      message: "Convite inválido ou expirado",
    })
  })
})