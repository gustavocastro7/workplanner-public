import { describe, it, expect, vi, beforeEach } from "vitest"
import { signMockPayload, MOCK_SIGNATURE_HEADER } from "@/lib/payments/mock"

const SECRET = "dev-only-webhook-secret"

const mockConnectDB = vi.fn()
const mockSubscription = { findOneAndUpdate: vi.fn() }
const mockTenant = { findByIdAndUpdate: vi.fn() }
const mockWebhookEvent = { create: vi.fn(), deleteOne: vi.fn() }
const mockLogAction = vi.fn().mockResolvedValue(undefined)

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/models/Subscription", () => ({ default: mockSubscription }))
vi.mock("@/models/Tenant", () => ({ default: mockTenant }))
vi.mock("@/models/WebhookEvent", () => ({ default: mockWebhookEvent }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))

function webhookRequest(body: string, signature?: string | null) {
  const headers: Record<string, string> = { "Content-Type": "application/json" }
  if (signature) headers[MOCK_SIGNATURE_HEADER] = signature
  return new Request("http://localhost/api/webhooks/payments", {
    method: "POST",
    headers,
    body,
  }) as unknown as import("next/server").NextRequest
}

const succeeded = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ id: "evt_1", type: "payment.succeeded", tenantId: "t1", plan: "pro", ...over })

const webhooksPaymentsModule = await import("@/app/api/webhooks/payments/route")

beforeEach(() => {
  vi.clearAllMocks()
  mockSubscription.findOneAndUpdate.mockResolvedValue({ _id: "sub-1" })
  mockTenant.findByIdAndUpdate.mockResolvedValue({ _id: "t1" })
  mockWebhookEvent.create.mockResolvedValue({ _id: "we-1" })
  mockWebhookEvent.deleteOne.mockResolvedValue({})
})

describe("POST /api/webhooks/payments — authentication", () => {
  // This endpoint cannot require a session: the gateway calls it. The
  // signature is the only thing preventing a stranger from activating
  // subscriptions at will.
  it("rejects an unsigned request without touching the database", async () => {
    const { POST } = webhooksPaymentsModule
    const response = await POST(webhookRequest(succeeded()))

    expect(response.status).toBe(400)
    expect(mockSubscription.findOneAndUpdate).not.toHaveBeenCalled()
    expect(mockWebhookEvent.create).not.toHaveBeenCalled()
  })

  it("rejects a forged signature", async () => {
    const body = succeeded()
    const { POST } = webhooksPaymentsModule
    const response = await POST(webhookRequest(body, signMockPayload(body, "attacker-secret")))

    expect(response.status).toBe(400)
    expect(mockSubscription.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it("rejects a body altered after it was signed", async () => {
    const signature = signMockPayload(succeeded(), SECRET)
    const tampered = succeeded({ tenantId: "victim-tenant" })

    const { POST } = webhooksPaymentsModule
    const response = await POST(webhookRequest(tampered, signature))

    expect(response.status).toBe(400)
    expect(mockSubscription.findOneAndUpdate).not.toHaveBeenCalled()
  })
})

describe("POST /api/webhooks/payments — handling", () => {
  it("activates the subscription on a signed success event", async () => {
    const body = succeeded()
    const { POST } = webhooksPaymentsModule
    const response = await POST(webhookRequest(body, signMockPayload(body, SECRET)))

    expect(response.status).toBe(200)
    expect(mockSubscription.findOneAndUpdate).toHaveBeenCalledWith(
      { tenantId: "t1" },
      expect.objectContaining({ status: "active", plan: "pro", paymentMethod: "stripe" }),
      expect.objectContaining({ upsert: true })
    )
    expect(mockTenant.findByIdAndUpdate).toHaveBeenCalledWith("t1", { subscriptionStatus: "active" })
  })

  it("marks the subscription overdue on a failure event", async () => {
    const body = JSON.stringify({ id: "evt_2", type: "payment.failed", tenantId: "t1" })
    const { POST } = webhooksPaymentsModule
    const response = await POST(webhookRequest(body, signMockPayload(body, SECRET)))

    expect(response.status).toBe(200)
    expect(mockSubscription.findOneAndUpdate).toHaveBeenCalledWith({ tenantId: "t1" }, { status: "overdue" })
  })

  it("acknowledges an event type it does not act on, so the gateway stops retrying", async () => {
    const body = JSON.stringify({ id: "evt_3", type: "invoice.created", tenantId: "t1" })
    const { POST } = webhooksPaymentsModule
    const response = await POST(webhookRequest(body, signMockPayload(body, SECRET)))

    expect(response.status).toBe(200)
    expect(mockSubscription.findOneAndUpdate).not.toHaveBeenCalled()
  })

  // Gateways deliver at-least-once; a redelivery must not extend the paid
  // period a second time.
  it("ignores a redelivered event instead of activating twice", async () => {
    mockWebhookEvent.create.mockRejectedValue(Object.assign(new Error("dup"), { code: 11000 }))

    const body = succeeded()
    const { POST } = webhooksPaymentsModule
    const response = await POST(webhookRequest(body, signMockPayload(body, SECRET)))
    const payload = await response.json()

    expect(response.status).toBe(200)
    expect(payload.duplicate).toBe(true)
    expect(mockSubscription.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it("claims the event before doing any work", async () => {
    const body = succeeded()
    const { POST } = webhooksPaymentsModule
    await POST(webhookRequest(body, signMockPayload(body, SECRET)))

    expect(mockWebhookEvent.create.mock.invocationCallOrder[0]).toBeLessThan(
      mockSubscription.findOneAndUpdate.mock.invocationCallOrder[0]!
    )
  })

  // A 500 tells the gateway to retry, so the claim must be released or the
  // retry would be swallowed as a duplicate and the payment lost.
  it("releases its claim and asks for a retry when handling fails", async () => {
    mockSubscription.findOneAndUpdate.mockRejectedValue(new Error("DB down"))

    const body = succeeded()
    const { POST } = webhooksPaymentsModule
    const response = await POST(webhookRequest(body, signMockPayload(body, SECRET)))

    expect(response.status).toBe(500)
    expect(mockWebhookEvent.deleteOne).toHaveBeenCalledWith({ provider: "stripe", eventId: "evt_1" })
  })
})
