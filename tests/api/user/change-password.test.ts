import { describe, it, expect, vi, beforeEach } from "vitest"

import { jsonRequest } from "../../helpers/tenant"

const mockAuth = vi.fn()
const mockConnectDB = vi.fn()
const mockUser = { findById: vi.fn() }
const mockLogAction = vi.fn().mockResolvedValue(undefined)

vi.mock("@/lib/auth", () => ({ auth: mockAuth }))
vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/models/User", () => ({ default: mockUser }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))

const userChangePasswordModule = await import("@/app/api/user/change-password/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/user/change-password (FR-023)", () => {
  it("changes the password when the current password is correct", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } })
    const user = {
      password: "old-hash",
      comparePassword: vi.fn().mockResolvedValue(true),
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockUser.findById.mockReturnValue({ select: vi.fn().mockResolvedValue(user) })

    const { POST } = userChangePasswordModule
    const response = await POST(
      jsonRequest("http://localhost/api/user/change-password", {
        currentPassword: "correct-password",
        newPassword: "newSecurePassword123",
      })
    )

    expect(response.status).toBe(200)
    expect(user.password).toBe("newSecurePassword123")
    expect(user.save).toHaveBeenCalled()
  })

  it("rejects an incorrect current password", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } })
    const user = { password: "old-hash", comparePassword: vi.fn().mockResolvedValue(false), save: vi.fn() }
    mockUser.findById.mockReturnValue({ select: vi.fn().mockResolvedValue(user) })

    const { POST } = userChangePasswordModule
    const response = await POST(
      jsonRequest("http://localhost/api/user/change-password", {
        currentPassword: "wrong-password",
        newPassword: "newSecurePassword123",
      })
    )

    expect(response.status).toBe(400)
    expect(user.save).not.toHaveBeenCalled()
  })

  it("rejects unauthenticated requests", async () => {
    mockAuth.mockResolvedValue(null)

    const { POST } = userChangePasswordModule
    const response = await POST(
      jsonRequest("http://localhost/api/user/change-password", {
        currentPassword: "x",
        newPassword: "newSecurePassword123",
      })
    )

    expect(response.status).toBe(401)
  })

  it("rejects a new password shorter than 8 characters", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } })

    const { POST } = userChangePasswordModule
    const response = await POST(
      jsonRequest("http://localhost/api/user/change-password", { currentPassword: "x", newPassword: "short" })
    )

    expect(response.status).toBe(400)
    expect(mockUser.findById).not.toHaveBeenCalled()
  })

  // D-012: the event is recorded; no password material ever is.
  it("logs the change without recording any password material", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1", activeTenant: "t1" } })
    const user = {
      _id: "user-1",
      password: "old-hash",
      comparePassword: vi.fn().mockResolvedValue(true),
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockUser.findById.mockReturnValue({ select: vi.fn().mockResolvedValue(user) })

    const { POST } = userChangePasswordModule
    await POST(jsonRequest("http://localhost/api/user/change-password", { currentPassword: "old", newPassword: "newpassword1" }))

    expect(mockLogAction).toHaveBeenCalledWith({
      tenantId: "t1",
      userId: "user-1",
      action: "password_changed",
      entity: "User",
      entityId: "user-1",
    })
  })

  it("does not log when the current password is wrong", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } })
    mockUser.findById.mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: "user-1",
        password: "old-hash",
        comparePassword: vi.fn().mockResolvedValue(false),
        save: vi.fn(),
      }),
    })

    const { POST } = userChangePasswordModule
    const response = await POST(
      jsonRequest("http://localhost/api/user/change-password", { currentPassword: "wrong", newPassword: "newpassword1" })
    )

    expect(response.status).toBe(400)
    expect(mockLogAction).not.toHaveBeenCalled()
  })
})
