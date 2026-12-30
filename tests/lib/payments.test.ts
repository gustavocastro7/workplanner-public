import { describe, it, expect, afterEach, vi } from "vitest"
import { MockPaymentProvider, signMockPayload } from "@/lib/payments/mock"
import { getPaymentProvider } from "@/lib/payments"

const SECRET = "test-secret"
const provider = new MockPaymentProvider(SECRET)

const payload = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ id: "evt_1", type: "payment.succeeded", tenantId: "t1", ...over })

describe("MockPaymentProvider — webhook verification", () => {
  it("accepts a correctly signed payload", () => {
    const body = payload()
    const result = provider.verifyWebhook(body, signMockPayload(body, SECRET))

    expect(result.ok).toBe(true)
    expect(result.ok && result.event).toMatchObject({ id: "evt_1", type: "payment.succeeded", tenantId: "t1" })
  })

  it("rejects a payload signed with the wrong secret", () => {
    const body = payload()
    const result = provider.verifyWebhook(body, signMockPayload(body, "not-the-secret"))

    expect(result).toEqual({ ok: false, reason: "invalid signature" })
  })

  it("rejects a payload whose body was altered after signing", () => {
    const signature = signMockPayload(payload(), SECRET)
    const tampered = payload({ tenantId: "someone-elses-tenant" })

    expect(provider.verifyWebhook(tampered, signature)).toEqual({ ok: false, reason: "invalid signature" })
  })

  it("rejects a missing signature rather than trusting the body", () => {
    expect(provider.verifyWebhook(payload(), null)).toEqual({ ok: false, reason: "missing signature" })
  })

  it("rejects a signature of the wrong length without throwing", () => {
    // timingSafeEqual throws on length mismatch; the length check must come first.
    expect(() => provider.verifyWebhook(payload(), "abc")).not.toThrow()
    expect(provider.verifyWebhook(payload(), "abc")).toEqual({ ok: false, reason: "invalid signature" })
  })

  it("rejects a correctly signed body that is not JSON", () => {
    const body = "not json"
    expect(provider.verifyWebhook(body, signMockPayload(body, SECRET))).toEqual({
      ok: false,
      reason: "malformed payload",
    })
  })

  it("rejects a correctly signed payload missing required fields", () => {
    const body = JSON.stringify({ id: "evt_1" })
    const result = provider.verifyWebhook(body, signMockPayload(body, SECRET))

    expect(result).toEqual({ ok: false, reason: "payload missing id, type or tenantId" })
  })
})

describe("MockPaymentProvider — checkout", () => {
  it("returns a local redirect, never anything resembling a real processor", async () => {
    const session = await provider.createCheckout({
      tenantId: "t1",
      plan: "starter",
      amountCents: 9900,
      currency: "BRL",
      returnUrl: "http://localhost:3000/admin/settings",
    })

    expect(session.redirectUrl.startsWith("/dev/checkout?")).toBe(true)
    expect(session.redirectUrl).not.toMatch(/stripe\.com|checkout\.stripe/)
    expect(session.sessionId).toMatch(/^mock_cs_/)
  })

  it("issues a distinct session each time", async () => {
    const request = {
      tenantId: "t1",
      plan: "starter",
      amountCents: 9900,
      currency: "BRL",
      returnUrl: "http://localhost:3000",
    }
    const [a, b] = await Promise.all([provider.createCheckout(request), provider.createCheckout(request)])

    expect(a.sessionId).not.toBe(b.sessionId)
  })
})

describe("provider selection", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("hands back the simulated provider in development", () => {
    vi.stubEnv("NODE_ENV", "development")
    expect(getPaymentProvider().isSimulated).toBe(true)
  })

  // The safety property: a simulated gateway reports success without taking
  // money. Reaching production it would activate paying customers for free.
  it("refuses to hand back a simulated provider in production", () => {
    vi.stubEnv("NODE_ENV", "production")
    expect(() => getPaymentProvider()).toThrow(/Refusing to use a simulated payment provider in production/)
  })
})
