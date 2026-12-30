import type { PaymentMethod } from "@/models/Subscription"

// D-001: Stripe is the only gateway for MVP, but the routes talk to this
// interface rather than to Stripe directly. That keeps the simulated provider
// used during development from leaking Stripe-shaped assumptions into the
// handlers, and makes the real adapter a single file to add.

export interface CheckoutRequest {
  tenantId: string
  plan: string
  amountCents: number
  currency: string
  // Where the gateway returns the payer once the flow ends.
  returnUrl: string
}

export interface CheckoutSession {
  sessionId: string
  // Where to send the payer to complete payment.
  redirectUrl: string
}

// The subset of gateway events the app acts on. Anything else is acknowledged
// and ignored rather than rejected — a gateway that receives a non-2xx retries.
export type PaymentEventType =
  | "payment.succeeded"
  | "payment.failed"
  | "charge.refunded"
  | "payment_intent.canceled"

export interface PaymentEvent {
  id: string
  type: PaymentEventType | string
  tenantId: string
  plan?: string
  amountCents?: number
  externalSubscriptionId?: string
}

export type WebhookVerification =
  | { ok: true; event: PaymentEvent }
  | { ok: false; reason: string }

export interface PaymentProvider {
  readonly id: PaymentMethod

  // True for providers that move no real money. The provider factory refuses
  // to hand one of these back in production.
  readonly isSimulated: boolean

  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>

  // Takes the raw request body — parsing before verifying would authenticate a
  // payload different from the one that was signed.
  verifyWebhook(rawBody: string, signature: string | null): WebhookVerification
}
