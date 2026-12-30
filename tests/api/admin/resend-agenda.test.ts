import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, FAKE_USER } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockProviderFindOne = vi.fn()
const mockSendTrackedEmail = vi.fn().mockResolvedValue({ status: "sent" })
const mockGenerateAgendaEmail = vi.fn().mockReturnValue({ subject: "Test Agenda", html: "<html></html>" })
const mockGetNextDayAppointments = vi.fn()

vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_TENANT, FAKE_USER),
}))
vi.mock("@/models/Provider", () => ({ Provider: { findOne: mockProviderFindOne } }))
vi.mock("@/lib/notifications", () => ({
  generateAgendaEmail: mockGenerateAgendaEmail,
  getNextDayAppointments: mockGetNextDayAppointments,
}))
vi.mock("@/lib/email", () => ({ sendTrackedEmail: mockSendTrackedEmail }))

const adminProvidersByIdResendAgendaModule = await import("@/app/api/admin/providers/[id]/resend-agenda/route")

beforeEach(() => {
  vi.clearAllMocks()
})

function resendRequest(providerId = "p1") {
  return new Request(`http://localhost/api/admin/providers/${providerId}/resend-agenda`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  }) as unknown as import("next/server").NextRequest
}

describe("POST /api/admin/providers/[id]/resend-agenda", () => {
  it("resends agenda to provider with upcoming appointments", async () => {
    mockProviderFindOne.mockReturnValue(mockQuery({ _id: "p1", name: "Provider A", email: "a@test.com" }))
    mockGetNextDayAppointments.mockResolvedValue([
      { clientName: "Client 1", locationAddress: "123 St", serviceName: "Cleaning", date: "2026-08-22", startTime: "09:00", endTime: "10:00" },
      { clientName: "Client 2", locationAddress: "456 Ave", serviceName: "Gardening", date: "2026-08-22", startTime: "11:00", endTime: "12:00" },
    ])

    const { POST } = adminProvidersByIdResendAgendaModule
    const response = await POST(resendRequest(), { params: Promise.resolve({ id: "p1" }) })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.sent).toBe(true)
    expect(body.appointmentCount).toBe(2)
    expect(mockSendTrackedEmail).toHaveBeenCalledTimes(1)
    expect(mockSendTrackedEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "a@test.com",
        type: "daily_agenda",
      })
    )
  })

  it("returns sent:false when no upcoming appointments", async () => {
    mockProviderFindOne.mockReturnValue(mockQuery({ _id: "p1", name: "Provider A", email: "a@test.com" }))
    mockGetNextDayAppointments.mockResolvedValue([])

    const { POST } = adminProvidersByIdResendAgendaModule
    const response = await POST(resendRequest(), { params: Promise.resolve({ id: "p1" }) })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.sent).toBe(false)
    expect(body.reason).toBe("No upcoming appointments")
    expect(mockSendTrackedEmail).not.toHaveBeenCalled()
  })

  it("returns 404 when provider not found", async () => {
    mockProviderFindOne.mockReturnValue(mockQuery(null))

    const { POST } = adminProvidersByIdResendAgendaModule
    const response = await POST(resendRequest("missing"), { params: Promise.resolve({ id: "missing" }) })
    const body = await response.json()

    expect(response.status).toBe(404)
    expect(body.error).toBe("Provider not found")
  })
})
