import { MockPaymentProvider } from "@/lib/payments/mock"
import { StripePaymentProvider } from "@/lib/payments/stripe"
import type { PaymentProvider } from "@/lib/payments/types"

export * from "@/lib/payments/types"

// D-001: Stripe is the chosen gateway, but no credentials exist yet, so the
// simulated provider stands in. When STRIPE_SECRET_KEY arrives, add the real
// adapter and select it here — nothing else in the app needs to change.
//
// The guard below is the point of this indirection. A simulated gateway
// reports success without moving money; reaching production it would show
// paying customers an activated subscription against no payment at all. That
// must fail loudly at startup rather than quietly at runtime.
export function getPaymentProvider(): PaymentProvider {
  const provider = resolveProvider()

  if (provider.isSimulated && process.env.NODE_ENV === "production") {
    throw new Error(
      "Refusing to use a simulated payment provider in production. " +
        "Set STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET, or disable payment routes."
    )
  }

  return provider
}

function resolveProvider(): PaymentProvider {
  if (process.env.STRIPE_SECRET_KEY) {
    return new StripePaymentProvider(process.env.STRIPE_WEBHOOK_SECRET ?? "")
  }
  return new MockPaymentProvider(mockWebhookSecret())
}

// Fixed default so a developer can sign a test payload without configuring
// anything. Harmless precisely because this provider cannot run in production.
function mockWebhookSecret(): string {
  return process.env.PAYMENT_WEBHOOK_SECRET || "dev-only-webhook-secret"
}

export function paymentsAreSimulated(): boolean {
  return getPaymentProvider().isSimulated
}
