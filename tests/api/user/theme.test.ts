import { describe, it, expect, vi, beforeEach } from "vitest"

import { jsonRequest } from "../../helpers/tenant"

const mockAuth = vi.fn()
const mockConnectDB = vi.fn()
const mockUser = { findByIdAndUpdate: vi.fn() }

vi.mock("@/lib/auth", () => ({ auth: mockAuth }))
vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/models/User", () => ({ default: mockUser }))

const userThemeModule = await import("@/app/api/user/theme/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/user/theme", () => {
  it("persists a valid theme choice", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } })
    mockUser.findByIdAndUpdate.mockResolvedValue({})

    const { POST } = userThemeModule
    const response = await POST(jsonRequest("http://localhost/api/user/theme", { theme: "carbon" }))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.theme).toBe("carbon")
    expect(mockUser.findByIdAndUpdate).toHaveBeenCalledWith("user-1", { themePreference: "carbon" })
  })

  it("rejects an invalid theme", async () => {
    mockAuth.mockResolvedValue({ user: { id: "user-1" } })

    const { POST } = userThemeModule
    const response = await POST(jsonRequest("http://localhost/api/user/theme", { theme: "neon" }))

    expect(response.status).toBe(400)
    expect(mockUser.findByIdAndUpdate).not.toHaveBeenCalled()
  })

  it("rejects unauthenticated requests", async () => {
    mockAuth.mockResolvedValue(null)

    const { POST } = userThemeModule
    const response = await POST(jsonRequest("http://localhost/api/user/theme", { theme: "blue" }))

    expect(response.status).toBe(401)
  })
})
