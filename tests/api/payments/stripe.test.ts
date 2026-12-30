import { describe, it, expect, vi, beforeEach } from "vitest"

const mockCreate = vi.fn()
const mockConstructEvent = vi.fn()
const mockGenerateTestHeaderString = vi.fn()

vi.mock("stripe", () => {
  return {
    default: class MockStripe {
      paymentIntents = { create: mockCreate }
      webhooks = {
        constructEvent: mockConstructEvent,
        generateTestHeaderString: mockGenerateTestHeaderString,
      }
      constructor(_key: string, _opts?: unknown) {}
    },
  }
})

process.env.STRIPE_SECRET_KEY = "sk_test_fake"

const { StripePaymentProvider } = await import("@/lib/payments/stripe")

const WEBHOOK_SECRET = "whsec_test_secret"

function makeStripeEvent(type: string, data: Record<string, unknown>) {
  return {
    id: `evt_${Math.random().toString(36).slice(2)}`,
    type,
    data: { object: data },
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("StripePaymentProvider", () => {
  describe("createCheckout", () => {
    it("returns a session with the PaymentIntent ID as sessionId", async () => {
      mockCreate.mockResolvedValue({ id: "pi_test_123", amount: 1000, currency: "brl" })

      const provider = new StripePaymentProvider(WEBHOOK_SECRET)
      const session = await provider.createCheckout({
        tenantId: "tenant-1",
        plan: "starter",
        amountCents: 1000,
        currency: "BRL",
        returnUrl: "http://localhost:3000/admin/settings",
      })

      expect(session.sessionId).toBe("pi_test_123")
      expect(session.redirectUrl).toBe("")
    })

    it("passes automatic_payment_methods enabled", async () => {
      mockCreate.mockResolvedValue({ id: "pi_test_456", amount: 2000, currency: "usd" })

      const provider = new StripePaymentProvider(WEBHOOK_SECRET)
      await provider.createCheckout({
        tenantId: "tenant-1",
        plan: "pro",
        amountCents: 2000,
        currency: "USD",
        returnUrl: "http://localhost:3000/admin/settings",
      })

      expect(mockCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          automatic_payment_methods: { enabled: true },
        })
      )
    })
  })

  describe("verifyWebhook", () => {
    it("returns ok:true for valid Stripe signature", () => {
      const payload = makeStripeEvent("payment_intent.succeeded", {
        metadata: { tenantId: "tenant-1", plan: "starter" },
        amount: 1000,
      })
      const rawBody = JSON.stringify(payload)
      const fakeSignature = "t=1234,v1=fakesig"

      mockGenerateTestHeaderString.mockReturnValue(fakeSignature)
      mockConstructEvent.mockReturnValue(payload)

      const provider = new StripePaymentProvider(WEBHOOK_SECRET)
      const result = provider.verifyWebhook(rawBody, fakeSignature)

      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.event.type).toBe("payment.succeeded")
        expect(result.event.tenantId).toBe("tenant-1")
      }
    })

    it("returns ok:false for invalid signature", () => {
      const payload = makeStripeEvent("payment_intent.succeeded", {
        metadata: { tenantId: "tenant-1" },
        amount: 1000,
      })
      const rawBody = JSON.stringify(payload)

      mockConstructEvent.mockImplementation(() => {
        throw new Error("No signatures found matching the expected signature")
      })

      const provider = new StripePaymentProvider(WEBHOOK_SECRET)
      const result = provider.verifyWebhook(rawBody, "invalid_signature")

      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.reason).toContain("No signatures found")
      }
    })

    it("maps Stripe event types correctly", () => {
      const cases: [string, string][] = [
        ["payment_intent.succeeded", "payment.succeeded"],
        ["payment_intent.payment_failed", "payment.failed"],
        ["charge.refunded", "charge.refunded"],
      ]

      for (const [stripeType, expectedType] of cases) {
        vi.clearAllMocks()

        const payload = makeStripeEvent(stripeType, {
          metadata: { tenantId: "tenant-1" },
          amount: 500,
        })
        mockConstructEvent.mockReturnValue(payload)

        const provider = new StripePaymentProvider(WEBHOOK_SECRET)
        const result = provider.verifyWebhook(JSON.stringify(payload), "sig")

        expect(result.ok).toBe(true)
        if (result.ok) {
          expect(result.event.type).toBe(expectedType)
        }
      }
    })
  })
})
