import { withSuperAdmin } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Tenant from "@/models/Tenant"
import Subscription from "@/models/Subscription"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

const PERIOD_DAYS = 30

// FR-022: super admin registers a manual payment (PIX/transfer/cash) and the
// company's subscription access is updated accordingly.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withSuperAdmin(request, async (req, user) => {
    try {
      await connectDB()

      const body = await req.json()
      const { method } = body

      if (!["pix", "transfer", "cash"].includes(method)) {
        return NextResponse.json({ error: "method must be one of: pix, transfer, cash" }, { status: 400 })
      }

      const now = new Date()
      const periodEnd = new Date(now)
      periodEnd.setDate(periodEnd.getDate() + PERIOD_DAYS)

      const subscription = await Subscription.findOneAndUpdate(
        { tenantId: id },
        {
          status: "active",
          paymentMethod: "manual",
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          $unset: { canceledAt: "" },
        },
        { new: true, upsert: true }
      )

      const tenant = await Tenant.findByIdAndUpdate(id, { subscriptionStatus: "active" }, { new: true })
      if (!tenant) {
        return NextResponse.json({ error: "Company not found" }, { status: 404 })
      }

      // D-012: a manual payment restores access with no processor record
      // behind it, so the trail is the only evidence it was registered.
      await logAction({
        tenantId: tenant._id,
        userId: user.id,
        action: "financial_transaction",
        entity: "Subscription",
        entityId: subscription._id,
        newData: { method, status: "active", currentPeriodStart: now, currentPeriodEnd: periodEnd },
      })

      return NextResponse.json({ subscription, tenant })
    } catch (error) {
      console.error("Error recording payment:", error)
      return NextResponse.json({ error: "Failed to record payment" }, { status: 500 })
    }
  })
}
