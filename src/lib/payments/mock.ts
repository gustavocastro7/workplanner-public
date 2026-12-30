import { createHmac, randomUUID, timingSafeEqual } from "node:crypto"
import type {
  CheckoutRequest,
  CheckoutSession,
  PaymentEvent,
  PaymentProvider,
  WebhookVerification,
} from "@/lib/payments/types"

// A stand-in gateway for development, used until real Stripe credentials
// exist. It moves no money, and `isSimulated` is what stops it reaching
// production (see ./index.ts).
//
// Signature verification here is real HMAC rather than a stub that returns
// true. A mock that waves every payload through would leave the webhook
// route's rejection path unexercised until the day it handles real money —
// exactly the wrong day to discover it was never wired up.

export const MOCK_SIGNATURE_HEADER = "x-payment-signature"

export function signMockPayload(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")
}

export class MockPaymentProvider implements PaymentProvider {
  readonly id = "stripe" as const
  readonly isSimulated = true

  constructor(private readonly webhookSecret: string) {}

  async createCheckout(request: CheckoutRequest): Promise<CheckoutSession> {
    const sessionId = `mock_cs_${randomUUID()}`
    const params = new URLSearchParams({
      session: sessionId,
      tenant: request.tenantId,
      plan: request.plan,
      amount: String(request.amountCents),
      returnUrl: request.returnUrl,
    })
    // Deliberately a local route, not an external URL: nothing here should
    // look like it reached a payment processor.
    return { sessionId, redirectUrl: `/dev/checkout?${params.toString()}` }
  }

  verifyWebhook(rawBody: string, signature: string | null): WebhookVerification {
    if (!signature) return { ok: false, reason: "missing signature" }

    const expected = signMockPayload(rawBody, this.webhookSecret)
    const given = Buffer.from(signature, "utf8")
    const want = Buffer.from(expected, "utf8")

    // Compare in constant time, and only after a length check — timingSafeEqual
    // throws on mismatched lengths, which would itself leak length.
    if (given.length !== want.length || !timingSafeEqual(given, want)) {
      return { ok: false, reason: "invalid signature" }
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(rawBody)
    } catch {
      return { ok: false, reason: "malformed payload" }
    }

    const event = parsed as Partial<PaymentEvent>
    if (!event || typeof event.id !== "string" || typeof event.type !== "string" || typeof event.tenantId !== "string") {
      return { ok: false, reason: "payload missing id, type or tenantId" }
    }

    return {
      ok: true,
      event: {
        id: event.id,
        type: event.type,
        tenantId: event.tenantId,
        ...(event.plan !== undefined ? { plan: event.plan } : {}),
        ...(event.amountCents !== undefined ? { amountCents: event.amountCents } : {}),
        ...(event.externalSubscriptionId !== undefined
          ? { externalSubscriptionId: event.externalSubscriptionId }
          : {}),
      },
    }
  }
}
