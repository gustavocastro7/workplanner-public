import { withSuperAdmin } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Tenant from "@/models/Tenant"
import Subscription from "@/models/Subscription"
import User from "@/models/User"
import { NextRequest, NextResponse } from "next/server"

// No pricing catalog exists yet in the spec/data model — this is a documented,
// conservative placeholder so MRR (FR-006 platform metrics) is computable at
// all. Replace with real plan pricing once billing plans are defined.
const PLAN_PRICES: Record<string, number> = {
  starter: 99,
  pro: 199,
  enterprise: 499,
}

// FR-020: platform-wide metrics without needing to log into individual companies.
export async function GET(request: NextRequest) {
  return withSuperAdmin(request, async () => {
    try {
      await connectDB()

      const [companiesByStatus, totalUsers, activeSubscriptions] = await Promise.all([
        Tenant.aggregate([{ $group: { _id: "$subscriptionStatus", count: { $sum: 1 } } }]),
        User.countDocuments(),
        Subscription.find({ status: "active" }).select("plan").lean(),
      ])

      const statusCounts: Record<string, number> = {
        trial: 0,
        active: 0,
        overdue: 0,
        suspended: 0,
        canceled: 0,
      }
      for (const row of companiesByStatus) statusCounts[row._id] = row.count

      const mrr = activeSubscriptions.reduce((sum, sub) => sum + (PLAN_PRICES[sub.plan] ?? 0), 0)
      const totalCompanies = Object.values(statusCounts).reduce((a, b) => a + b, 0)

      return NextResponse.json({
        totalCompanies,
        companiesByStatus: statusCounts,
        totalUsers,
        mrr,
      })
    } catch (error) {
      console.error("Error building platform metrics:", error)
      return NextResponse.json({ error: "Failed to build platform metrics" }, { status: 500 })
    }
  })
}
