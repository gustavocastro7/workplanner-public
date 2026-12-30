import Stripe from "stripe"
import type {
  CheckoutRequest,
  CheckoutSession,
  PaymentEvent,
  PaymentProvider,
  WebhookVerification,
} from "@/lib/payments/types"

export class StripePaymentProvider implements PaymentProvider {
  readonly id = "stripe" as const
  readonly isSimulated = false

  private readonly stripe: Stripe
  private readonly webhookSecret: string

  constructor(webhookSecret: string) {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: "2026-08-26.dahlia" as any,
    })
    this.webhookSecret = webhookSecret
  }

  async createCheckout(request: CheckoutRequest): Promise<CheckoutSession> {
    const paymentIntent = await this.stripe.paymentIntents.create({
      amount: request.amountCents,
      currency: request.currency,
      automatic_payment_methods: { enabled: true },
      metadata: {
        tenantId: request.tenantId,
        plan: request.plan,
      },
    })

    return {
      sessionId: paymentIntent.id,
      redirectUrl: "",
    }
  }

  verifyWebhook(rawBody: string, signature: string | null): WebhookVerification {
    if (!signature) return { ok: false, reason: "missing signature" }

    let stripeEvent: Stripe.Event
    try {
      stripeEvent = this.stripe.webhooks.constructEvent(
        rawBody,
        signature,
        this.webhookSecret
      )
    } catch (error) {
      return { ok: false, reason: (error as Error).message }
    }

    const dataObject = stripeEvent.data.object as unknown as Record<string, unknown>
    const metadata = (dataObject.metadata ?? {}) as Record<string, unknown>

    const typeMap: Record<string, PaymentEvent["type"]> = {
      "payment_intent.succeeded": "payment.succeeded",
      "payment_intent.payment_failed": "payment.failed",
      "charge.refunded": "charge.refunded",
      "payment_intent.canceled": "payment_intent.canceled",
    }

    const mappedType = typeMap[stripeEvent.type]
    if (!mappedType) {
      return { ok: false, reason: `unhandled event type: ${stripeEvent.type}` }
    }

    const event: PaymentEvent = {
      id: stripeEvent.id,
      type: mappedType,
      tenantId: (metadata.tenantId as string) ?? "",
      ...(metadata.plan !== undefined ? { plan: metadata.plan as string } : {}),
      ...(typeof dataObject.amount === "number"
        ? { amountCents: dataObject.amount as number }
        : {}),
    }

    return { ok: true, event }
  }
}
