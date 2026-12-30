import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

const mockPingDatabase = vi.fn()

vi.mock("@/lib/mongodb", () => ({
  pingDatabase: mockPingDatabase,
}))

const healthModule = await import("@/app/api/health/route")

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("returns 200 with connected status when database is reachable", async () => {
    mockPingDatabase.mockResolvedValue("connected")

    const { GET } = healthModule
    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.status).toBe("ok")
    expect(body.database).toBe("connected")
    expect(body).toHaveProperty("timestamp")
    expect(body).toHaveProperty("uptime")
  })

  it("returns 503 with disconnected status when database is unreachable", async () => {
    mockPingDatabase.mockResolvedValue("disconnected")

    const { GET } = healthModule
    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(503)
    expect(body.status).toBe("error")
    expect(body.database).toBe("disconnected")
  })

  it("returns 503 with error status when pingDatabase throws", async () => {
    mockPingDatabase.mockRejectedValue(new Error("Connection timeout"))

    const { GET } = healthModule
    const response = await GET()
    const body = await response.json()

    expect(response.status).toBe(503)
    expect(body.status).toBe("error")
    expect(body.database).toBe("error")
  })

  it("exposes version and commit on a healthy response", async () => {
    vi.stubEnv("APP_VERSION", "1.2.3")
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "abc1234def5678")
    mockPingDatabase.mockResolvedValue("connected")

    const body = await (await healthModule.GET()).json()

    expect(body.version).toBe("1.2.3")
    expect(body.commit).toBe("abc1234def5678")
  })

  it("exposes version and commit when the database is down (503)", async () => {
    vi.stubEnv("APP_VERSION", "1.2.3")
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "abc1234def5678")
    mockPingDatabase.mockResolvedValue("disconnected")

    const response = await healthModule.GET()
    const body = await response.json()

    expect(response.status).toBe(503)
    expect(body.version).toBe("1.2.3")
    expect(body.commit).toBe("abc1234def5678")
  })

  it("exposes version and commit when pingDatabase throws", async () => {
    vi.stubEnv("APP_VERSION", "1.2.3")
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "abc1234def5678")
    mockPingDatabase.mockRejectedValue(new Error("boom"))

    const body = await (await healthModule.GET()).json()

    expect(body.version).toBe("1.2.3")
    expect(body.commit).toBe("abc1234def5678")
  })

  it("reports commit as null outside Vercel", async () => {
    vi.stubEnv("APP_VERSION", "1.2.3")
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "")
    mockPingDatabase.mockResolvedValue("connected")

    const body = await (await healthModule.GET()).json()

    expect(body.commit).toBeNull()
  })
})
