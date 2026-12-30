import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { mockQuery } from "../../helpers/mongoose"

const mockConnectDB = vi.fn().mockResolvedValue(undefined)
const mockTenantFind = vi.fn()
const mockProviderFind = vi.fn()
const mockSendTrackedEmail = vi.fn().mockResolvedValue({ status: "sent" })
const mockGenerateAgendaEmail = vi.fn().mockReturnValue({ subject: "Test Agenda", html: "<html></html>" })
const mockGetNextDayAppointments = vi.fn()

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/models/Tenant", () => ({ default: { find: mockTenantFind } }))
vi.mock("@/models/Provider", () => ({ Provider: { find: mockProviderFind } }))
vi.mock("@/lib/notifications", () => ({
  generateAgendaEmail: mockGenerateAgendaEmail,
  getNextDayAppointments: mockGetNextDayAppointments,
}))
vi.mock("@/lib/email", () => ({ sendTrackedEmail: mockSendTrackedEmail }))

const cronSendDailyAgendasModule = await import("@/app/api/cron/send-daily-agendas/route")

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function cronRequest(path = "http://localhost/api/cron/send-daily-agendas", secret = "test-secret") {
  return new Request(path, {
    method: "GET",
    headers: { authorization: `Bearer ${secret}` },
  }) as unknown as import("next/server").NextRequest
}

describe("GET /api/cron/send-daily-agendas", () => {
  it("sends agendas to providers when send time matches", async () => {
    vi.setSystemTime(new Date("2026-08-21T11:05:00Z"))

    mockTenantFind.mockReturnValue(
      mockQuery([{ _id: "t1", name: "Acme", settings: { dailyAgendaSendTime: "11:00" } }])
    )
    mockProviderFind.mockReturnValue(
      mockQuery([
        { _id: "p1", name: "Provider A", email: "a@test.com" },
        { _id: "p2", name: "Provider B", email: "b@test.com" },
      ])
    )
    mockGetNextDayAppointments
      .mockResolvedValueOnce([{ clientName: "Client", locationAddress: "123 St", serviceName: "Cleaning", date: "2026-08-22", startTime: "09:00", endTime: "10:00" }])
      .mockResolvedValueOnce([{ clientName: "Client", locationAddress: "123 St", serviceName: "Cleaning", date: "2026-08-22", startTime: "09:00", endTime: "10:00" }])

    process.env.CRON_SECRET = "test-secret"
    const { GET } = cronSendDailyAgendasModule
    const response = await GET(cronRequest())
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.emailsSent).toBe(2)
    expect(body.providersContacted).toBe(2)
    expect(mockSendTrackedEmail).toHaveBeenCalledTimes(2)
    delete process.env.CRON_SECRET
  })

  it("sends agendas regardless of configured send time (single daily cron invocation)", async () => {
    vi.setSystemTime(new Date("2026-08-21T11:05:00Z"))

    mockTenantFind.mockReturnValue(
      mockQuery([{ _id: "t1", name: "Acme", settings: { dailyAgendaSendTime: "08:00" } }])
    )
    mockProviderFind.mockReturnValue(
      mockQuery([{ _id: "p1", name: "Provider A", email: "a@test.com" }])
    )
    mockGetNextDayAppointments.mockResolvedValueOnce([
      { clientName: "Client", locationAddress: "123 St", serviceName: "Cleaning", date: "2026-08-22", startTime: "09:00", endTime: "10:00" },
    ])

    process.env.CRON_SECRET = "test-secret"
    const { GET } = cronSendDailyAgendasModule
    const response = await GET(cronRequest())
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.emailsSent).toBe(1)
    expect(body.providersContacted).toBe(1)
    expect(mockSendTrackedEmail).toHaveBeenCalledTimes(1)
    delete process.env.CRON_SECRET
  })

  it("skips tenants with emailNotifications disabled", async () => {
    vi.setSystemTime(new Date("2026-08-21T11:05:00Z"))

    mockTenantFind.mockReturnValue(mockQuery([]))

    process.env.CRON_SECRET = "test-secret"
    const { GET } = cronSendDailyAgendasModule
    const response = await GET(cronRequest())
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.emailsSent).toBe(0)
    expect(mockSendTrackedEmail).not.toHaveBeenCalled()
    delete process.env.CRON_SECRET
  })

  it("returns 401 without valid CRON_SECRET", async () => {
    process.env.CRON_SECRET = "test-secret"
    const { GET } = cronSendDailyAgendasModule
    const response = await GET(cronRequest("http://localhost/api/cron/send-daily-agendas", "wrong-secret"))

    expect(response.status).toBe(401)
    const body = await response.json()
    expect(body.error).toBe("Unauthorized")
    delete process.env.CRON_SECRET
  })

  it("handles providers with no email gracefully", async () => {
    vi.setSystemTime(new Date("2026-08-21T11:05:00Z"))

    mockTenantFind.mockReturnValue(
      mockQuery([{ _id: "t1", name: "Acme", settings: { dailyAgendaSendTime: "11:00" } }])
    )
    mockProviderFind.mockReturnValue(
      mockQuery([
        { _id: "p1", name: "Provider A", email: undefined },
        { _id: "p2", name: "Provider B", email: "b@test.com" },
      ])
    )
    mockGetNextDayAppointments.mockResolvedValue([
      { clientName: "Client", locationAddress: "123 St", serviceName: "Cleaning", date: "2026-08-22", startTime: "09:00", endTime: "10:00" },
    ])

    process.env.CRON_SECRET = "test-secret"
    const { GET } = cronSendDailyAgendasModule
    const response = await GET(cronRequest())
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.emailsSent).toBe(1)
    expect(mockSendTrackedEmail).toHaveBeenCalledTimes(1)
    delete process.env.CRON_SECRET
  })
})
