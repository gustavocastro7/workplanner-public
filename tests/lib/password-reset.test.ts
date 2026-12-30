import { describe, it, expect, vi, beforeEach } from "vitest"

const mockUser = { findOne: vi.fn() }
const mockSendTrackedEmail = vi.fn().mockResolvedValue({})

vi.mock("@/models/User", () => ({ default: mockUser }))
vi.mock("@/lib/email", () => ({ sendTrackedEmail: mockSendTrackedEmail }))

const passwordResetModule = await import("@/lib/password-reset")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("requestPasswordReset (FR-023)", () => {
  it("sets a token hash + expiry and emails the reset link when the user exists", async () => {
    const user = {
      email: "a@test.com",
      name: "Admin",
      isActive: true,
      activeTenant: "tenant-1",
      tenants: [{ tenantId: "tenant-1" }],
      resetPasswordTokenHash: undefined as string | undefined,
      resetPasswordExpires: undefined as Date | undefined,
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockUser.findOne.mockResolvedValue(user)

    const { requestPasswordReset } = passwordResetModule
    await requestPasswordReset("a@test.com", "http://localhost:3000")

    expect(user.resetPasswordTokenHash).toBeTruthy()
    expect(user.resetPasswordExpires).toBeInstanceOf(Date)
    expect(user.save).toHaveBeenCalled()
    expect(mockSendTrackedEmail).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1", to: "a@test.com", type: "password_reset" })
    )
  })

  it("does nothing when no user matches the email (avoids enumeration)", async () => {
    mockUser.findOne.mockResolvedValue(null)

    const { requestPasswordReset } = passwordResetModule
    await requestPasswordReset("missing@test.com", "http://localhost:3000")

    expect(mockSendTrackedEmail).not.toHaveBeenCalled()
  })

  it("does nothing for a deactivated user", async () => {
    mockUser.findOne.mockResolvedValue({ isActive: false, save: vi.fn() })

    const { requestPasswordReset } = passwordResetModule
    await requestPasswordReset("inactive@test.com", "http://localhost:3000")

    expect(mockSendTrackedEmail).not.toHaveBeenCalled()
  })
})

describe("resetPassword (FR-023)", () => {
  it("sets the new password and clears the token when it matches and hasn't expired", async () => {
    const user = {
      password: "old-hash",
      resetPasswordTokenHash: "will-be-overwritten-by-mock",
      resetPasswordExpires: new Date(Date.now() + 1000 * 60),
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockUser.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(user) })

    const { resetPassword } = passwordResetModule
    const result = await resetPassword("some-raw-token", "newSecurePassword123")

    expect(result.success).toBe(true)
    expect(user.password).toBe("newSecurePassword123")
    expect(user.resetPasswordTokenHash).toBeUndefined()
    expect(user.save).toHaveBeenCalled()
  })

  it("fails when no user matches the token (missing, expired, or wrong)", async () => {
    mockUser.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(null) })

    const { resetPassword } = passwordResetModule
    const result = await resetPassword("bogus-token", "newSecurePassword123")

    expect(result.success).toBe(false)
  })
})
