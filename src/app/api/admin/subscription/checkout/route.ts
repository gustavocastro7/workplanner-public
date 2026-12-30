import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { getPaymentProvider } from "@/lib/payments"
import Subscription from "@/models/Subscription"
import { NextRequest, NextResponse } from "next/server"

// Plan prices live here rather than in the database: they are product
// decisions, not tenant data, and a tenant must never be able to influence
// what it is charged.
const PLAN_PRICES_CENTS: Record<string, number> = {
  starter: 9900,
  pro: 19900,
}

const CURRENCY = "BRL"

// FR-021/FR-022: a company admin starts payment for their own subscription.
// The gateway confirms it asynchronously via /api/webhooks/payments — this
// route never marks anything paid.
export async function POST(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const body = await req.json().catch(() => ({}))
      const subscription = await Subscription.findOne({ tenantId: tenant._id }).lean()
      const plan = (body.plan as string) || subscription?.plan || tenant.plan || "starter"

      const amountCents = PLAN_PRICES_CENTS[plan]
      if (amountCents === undefined) {
        return NextResponse.json(
          { error: `Unknown plan: ${plan}. Available: ${Object.keys(PLAN_PRICES_CENTS).join(", ")}` },
          { status: 400 }
        )
      }

      const provider = getPaymentProvider()
      const session = await provider.createCheckout({
        tenantId: String(tenant._id),
        plan,
        amountCents,
        currency: CURRENCY,
        returnUrl: `${new URL(req.url).origin}/admin/settings`,
      })

      return NextResponse.json({
        sessionId: session.sessionId,
        redirectUrl: session.redirectUrl,
        plan,
        amountCents,
        currency: CURRENCY,
        // Surfaced so the UI can say plainly that no money will move. Callers
        // should not have to infer this from the redirect URL.
        simulated: provider.isSimulated,
      })
    } catch (error) {
      console.error("Error creating checkout session:", error)
      return NextResponse.json({ error: "Failed to create checkout session" }, { status: 500 })
    }
  })
}
