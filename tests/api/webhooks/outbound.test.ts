import { describe, it, expect, vi, beforeEach } from "vitest"

import { jsonRequest } from "../../helpers/tenant"

const mockProcessDeliveries = vi.fn()

vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))
vi.mock("@/lib/webhooks", () => ({ processDeliveries: mockProcessDeliveries }))

const webhooksOutboundModule = await import("@/app/api/webhooks/outbound/route")

beforeEach(() => {
  vi.clearAllMocks()
  process.env.CRON_SECRET = "test_cron_secret"
})

describe("POST /api/webhooks/outbound", () => {
  it("rejects requests without the internal secret", async () => {
    const { POST } = webhooksOutboundModule
    const response = await POST(jsonRequest("http://localhost/api/webhooks/outbound", {}, "POST"))

    expect(response.status).toBe(401)
    expect(mockProcessDeliveries).not.toHaveBeenCalled()
  })

  it("rejects wrong secret values", async () => {
    const { POST } = webhooksOutboundModule
    const response = await POST(
      new Request("http://localhost/api/webhooks/outbound", {
        method: "POST",
        headers: { "x-internal-secret": "wrong" },
      }) as unknown as import("next/server").NextRequest
    )

    expect(response.status).toBe(401)
  })

  it("processes the delivery queue when authorized", async () => {
    mockProcessDeliveries.mockResolvedValue(7)

    const { POST } = webhooksOutboundModule
    const response = await POST(
      new Request("http://localhost/api/webhooks/outbound", {
        method: "POST",
        headers: { "x-internal-secret": "test_cron_secret" },
      }) as unknown as import("next/server").NextRequest
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body).toEqual({ success: true, processed: 7 })
  })

  it("returns 500 when processing throws", async () => {
    mockProcessDeliveries.mockRejectedValue(new Error("db down"))

    const { POST } = webhooksOutboundModule
    const response = await POST(
      new Request("http://localhost/api/webhooks/outbound", {
        method: "POST",
        headers: { "x-internal-secret": "test_cron_secret" },
      }) as unknown as import("next/server").NextRequest
    )

    expect(response.status).toBe(500)
  })
})

describe("GET /api/webhooks/outbound (Vercel Cron)", () => {
  it("runs the same queue processor via GET with secret query param", async () => {
    mockProcessDeliveries.mockResolvedValue(3)

    const { GET } = webhooksOutboundModule
    const response = await GET(
      jsonRequest("http://localhost/api/webhooks/outbound?secret=test_cron_secret", undefined, "GET")
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.processed).toBe(3)
  })
})
