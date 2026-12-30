import { connectDB } from "@/lib/db"
import { getPaymentProvider } from "@/lib/payments"
import { MOCK_SIGNATURE_HEADER } from "@/lib/payments/mock"
import Subscription from "@/models/Subscription"
import Tenant from "@/models/Tenant"
import WebhookEvent from "@/models/WebhookEvent"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

const PERIOD_DAYS = 30
const DUPLICATE_KEY = 11000

// This endpoint is unauthenticated by necessity — the gateway calls it, not a
// logged-in user. The signature is the only thing standing between it and an
// attacker activating subscriptions for free, so verification happens before
// anything is parsed or written.
export async function POST(request: NextRequest) {
  const provider = getPaymentProvider()

  // Read the body as text: verifying a re-serialised object would authenticate
  // a payload different from the one that was signed.
  const rawBody = await request.text()
  const signature = request.headers.get(MOCK_SIGNATURE_HEADER) ?? request.headers.get("stripe-signature")

  const verified = provider.verifyWebhook(rawBody, signature)
  if (!verified.ok) {
    // 400, not 500: a bad signature is not a transient failure and retrying it
    // will not help.
    return NextResponse.json({ error: verified.reason }, { status: 400 })
  }

  const { event } = verified

  try {
    await connectDB()

    // Claim the event before acting on it. A duplicate key means another
    // delivery already did the work.
    try {
      await WebhookEvent.create({
        provider: provider.id,
        eventId: event.id,
        type: event.type,
        tenantId: event.tenantId,
      })
    } catch (error) {
      if ((error as { code?: number }).code === DUPLICATE_KEY) {
        return NextResponse.json({ received: true, duplicate: true })
      }
      throw error
    }

    if (event.type === "payment.succeeded") {
      await activateSubscription(event.tenantId, event.plan, event.externalSubscriptionId, provider.id)
    } else if (event.type === "payment.failed") {
      await markOverdue(event.tenantId)
    } else if (event.type === "charge.refunded") {
      await logAction({
        tenantId: event.tenantId,
        userId: event.tenantId,
        action: "financial_transaction",
        entity: "Appointment",
        entityId: event.tenantId,
        newData: { refundAmountCents: event.amountCents, stripeEventId: event.id },
      })
    } else if (event.type === "payment_intent.canceled") {
      await Subscription.findOneAndUpdate({ tenantId: event.tenantId }, { status: "canceled" })
      await Tenant.findByIdAndUpdate(event.tenantId, { subscriptionStatus: "canceled" })
      await logAction({
        tenantId: event.tenantId,
        userId: event.tenantId,
        action: "financial_transaction",
        entity: "Subscription",
        entityId: event.tenantId,
        newData: { status: "canceled", stripeEventId: event.id },
      })
    }
    // Any other event type is acknowledged and ignored — returning non-2xx
    // would make the gateway retry something we will never act on.

    return NextResponse.json({ received: true })
  } catch (error) {
    console.error("Error handling payment webhook:", error)
    // 500 so the gateway retries; the event id was recorded, but a failure
    // here means the work did not complete.
    await WebhookEvent.deleteOne({ provider: provider.id, eventId: event.id }).catch(() => {})
    return NextResponse.json({ error: "Failed to handle event" }, { status: 500 })
  }
}

async function activateSubscription(
  tenantId: string,
  plan: string | undefined,
  externalSubscriptionId: string | undefined,
  paymentMethod: string
) {
  const now = new Date()
  const periodEnd = new Date(now)
  periodEnd.setDate(periodEnd.getDate() + PERIOD_DAYS)

  const subscription = await Subscription.findOneAndUpdate(
    { tenantId },
    {
      status: "active",
      paymentMethod,
      ...(plan ? { plan } : {}),
      ...(externalSubscriptionId ? { externalSubscriptionId } : {}),
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      $unset: { canceledAt: "" },
    },
    { new: true, upsert: true }
  )

  await Tenant.findByIdAndUpdate(tenantId, { subscriptionStatus: "active" })

  // D-012: the payer is the gateway, not a session user, so the acting user is
  // the tenant itself rather than a person.
  await logAction({
    tenantId,
    userId: tenantId,
    action: "financial_transaction",
    entity: "Subscription",
    entityId: subscription._id,
    newData: { status: "active", paymentMethod, currentPeriodEnd: periodEnd },
  })
}

// FR-032: an expiry sets the subscription overdue and notifies the admin; the
// company is not suspended here, which stays a super-admin decision.
async function markOverdue(tenantId: string) {
  await Subscription.findOneAndUpdate({ tenantId }, { status: "overdue" })
  await Tenant.findByIdAndUpdate(tenantId, { subscriptionStatus: "overdue" })
}
