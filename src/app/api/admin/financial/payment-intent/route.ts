import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { getPaymentProvider } from "@/lib/payments"
import { NextRequest, NextResponse } from "next/server"

const SUPPORTED_CURRENCIES = ["BRL", "USD", "EUR"]

export async function POST(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const body = await req.json().catch(() => ({}))
      const { amountCents, currency = "BRL", description } = body as {
        amountCents?: number
        currency?: string
        description?: string
      }

      if (typeof amountCents !== "number" || !Number.isInteger(amountCents) || amountCents <= 0) {
        return NextResponse.json(
          { error: "amountCents must be a positive integer" },
          { status: 400 }
        )
      }

      if (!SUPPORTED_CURRENCIES.includes(currency)) {
        return NextResponse.json(
          { error: `Unsupported currency: ${currency}. Supported: ${SUPPORTED_CURRENCIES.join(", ")}` },
          { status: 400 }
        )
      }

      const provider = getPaymentProvider()
      const session = await provider.createCheckout({
        tenantId: String(tenant._id),
        plan: "appointment",
        amountCents,
        currency,
        returnUrl: `${new URL(req.url).origin}/admin/financial`,
      })

      return NextResponse.json({
        clientSecret: session.sessionId,
        amountCents,
        currency,
        simulated: provider.isSimulated,
      })
    } catch (error) {
      console.error("Error creating payment intent:", error)
      return NextResponse.json({ error: "Failed to create payment intent" }, { status: 500 })
    }
  })
}
