import { describe, it, expect, vi, beforeEach } from "vitest"

import { jsonRequest } from "../../helpers/tenant"

const mockAuth = vi.fn()
const mockConnectDB = vi.fn()
const mockUser = { findById: vi.fn(), findOne: vi.fn() }
const mockLogAction = vi.fn().mockResolvedValue(undefined)

vi.mock("@/lib/auth", () => ({ auth: mockAuth }))
vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/models/User", () => ({ default: mockUser }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))

const userChangeEmailModule = await import("@/app/api/user/change-email/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/user/change-email", () => {
  it("changes the email when the current password is correct", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } })
    const user = {
      _id: "user-1",
      email: "old@test.com",
      password: "old-hash",
      comparePassword: vi.fn().mockResolvedValue(true),
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockUser.findById.mockReturnValue({ select: vi.fn().mockResolvedValue(user) })
    mockUser.findOne.mockResolvedValue(null)

    const { POST } = userChangeEmailModule
    const response = await POST(
      jsonRequest("http://localhost/api/user/change-email", {
        newEmail: "New@Test.com",
        currentPassword: "correct-password",
      })
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(user.email).toBe("new@test.com")
    expect(user.save).toHaveBeenCalled()
    expect(body.email).toBe("new@test.com")
  })

  it("rejects an incorrect current password", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } })
    const user = {
      email: "old@test.com",
      password: "old-hash",
      comparePassword: vi.fn().mockResolvedValue(false),
      save: vi.fn(),
    }
    mockUser.findById.mockReturnValue({ select: vi.fn().mockResolvedValue(user) })

    const { POST } = userChangeEmailModule
    const response = await POST(
      jsonRequest("http://localhost/api/user/change-email", {
        newEmail: "new@test.com",
        currentPassword: "wrong-password",
      })
    )

    expect(response.status).toBe(400)
    expect(user.save).not.toHaveBeenCalled()
  })

  it("rejects unauthenticated requests", async () => {
    mockAuth.mockResolvedValue(null)

    const { POST } = userChangeEmailModule
    const response = await POST(
      jsonRequest("http://localhost/api/user/change-email", { newEmail: "new@test.com", currentPassword: "x" })
    )

    expect(response.status).toBe(401)
  })

  it("rejects an invalid email format", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } })

    const { POST } = userChangeEmailModule
    const response = await POST(
      jsonRequest("http://localhost/api/user/change-email", { newEmail: "not-an-email", currentPassword: "x" })
    )

    expect(response.status).toBe(400)
    expect(mockUser.findById).not.toHaveBeenCalled()
  })

  it("rejects an email already used by another user", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } })
    const user = {
      email: "old@test.com",
      password: "old-hash",
      comparePassword: vi.fn().mockResolvedValue(true),
      save: vi.fn(),
    }
    mockUser.findById.mockReturnValue({ select: vi.fn().mockResolvedValue(user) })
    mockUser.findOne.mockResolvedValue({ _id: "user-2", email: "new@test.com" })

    const { POST } = userChangeEmailModule
    const response = await POST(
      jsonRequest("http://localhost/api/user/change-email", { newEmail: "new@test.com", currentPassword: "correct" })
    )

    expect(response.status).toBe(400)
    expect(user.save).not.toHaveBeenCalled()
  })

  it("logs the change", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1", activeTenant: "t1" } })
    const user = {
      _id: "user-1",
      email: "old@test.com",
      password: "old-hash",
      comparePassword: vi.fn().mockResolvedValue(true),
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockUser.findById.mockReturnValue({ select: vi.fn().mockResolvedValue(user) })
    mockUser.findOne.mockResolvedValue(null)

    const { POST } = userChangeEmailModule
    await POST(
      jsonRequest("http://localhost/api/user/change-email", { newEmail: "new@test.com", currentPassword: "correct" })
    )

    expect(mockLogAction).toHaveBeenCalledWith({
      tenantId: "t1",
      userId: "user-1",
      action: "email_changed",
      entity: "User",
      entityId: "user-1",
      oldData: { email: "old@test.com" },
      newData: { email: "new@test.com" },
    })
  })
})
