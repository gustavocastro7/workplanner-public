import { withSuperAdmin } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Tenant from "@/models/Tenant"
import Subscription from "@/models/Subscription"
import ServiceFact from "@/models/ServiceFact"
import { NextRequest, NextResponse } from "next/server"

// FR-020/FR-032: super admin suspends/reactivates a company. Suspending or
// canceling cascades to cancel all future, non-executed appointments.
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withSuperAdmin(request, async (req) => {
    try {
      await connectDB()

      const body = await req.json()
      const { subscriptionStatus } = body

      const validStatuses = ["trial", "active", "overdue", "suspended", "canceled"]
      if (!validStatuses.includes(subscriptionStatus)) {
        return NextResponse.json({ error: `subscriptionStatus must be one of: ${validStatuses.join(", ")}` }, { status: 400 })
      }

      const tenant = await Tenant.findByIdAndUpdate(id, { subscriptionStatus }, { new: true })
      if (!tenant) {
        return NextResponse.json({ error: "Company not found" }, { status: 404 })
      }

      await Subscription.findOneAndUpdate({ tenantId: id }, { status: subscriptionStatus })

      let canceledAppointments = 0
      if (subscriptionStatus === "suspended" || subscriptionStatus === "canceled") {
        const result = await ServiceFact.updateMany(
          { tenantId: id, date: { $gte: new Date() }, status: { $nin: ["executed", "canceled"] } },
          { $set: { status: "canceled" } }
        )
        canceledAppointments = result.modifiedCount
      }

      return NextResponse.json({ tenant, canceledAppointments })
    } catch (error) {
      console.error("Error updating company:", error)
      return NextResponse.json({ error: "Failed to update company" }, { status: 500 })
    }
  })
}
