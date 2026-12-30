import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import ServiceFact from "@/models/ServiceFact"
import { addMonths, dayStart, startOfTenantToday, tenantTimezone, todayInTimezone } from "@/lib/timezone"
import { NextRequest, NextResponse } from "next/server"

const MONTHS_BACK = 6

// D-010: the chart window starts at the first of the month MONTHS_BACK-1 back,
// measured in the tenant's timezone — near a month boundary the server's own
// month can differ.
function chartWindowStart(timeZone: string) {
  const [year, month] = todayInTimezone(timeZone).split("-")
  const firstOfThisMonth = dayStart(`${year}-${month}-01`)
  return addMonths(firstOfThisMonth, -(MONTHS_BACK - 1))
}

// FR-015/FR-016: status counts, revenue/cost/profit for executed appointments,
// and the chart data the dashboard UI renders (monthly revenue, services per
// month, most active providers, most profitable clients).
export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const timeZone = tenantTimezone(tenant)
      const since = chartWindowStart(timeZone)

      const [statusCounts, totals, monthlyRevenue, servicesPerMonth, topProviders, topClients] = await Promise.all([
        ServiceFact.aggregate([
          { $match: { tenantId: tenant._id } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        ServiceFact.aggregate([
          { $match: { tenantId: tenant._id, status: "executed" } },
          {
            $group: {
              _id: null,
              revenue: { $sum: "$totalToCharge" },
              costs: { $sum: "$totalProviderPayment" },
              // profit is the persisted fact profit (it includes expenses), so revenue - costs no longer equals it.
              profit: { $sum: "$profit" },
            },
          },
        ]),
        ServiceFact.aggregate([
          { $match: { tenantId: tenant._id, status: "executed", date: { $gte: since } } },
          {
            $group: {
              _id: { year: { $year: "$date" }, month: { $month: "$date" } },
              revenue: { $sum: "$totalToCharge" },
            },
          },
          { $sort: { "_id.year": 1, "_id.month": 1 } },
        ]),
        ServiceFact.aggregate([
          { $match: { tenantId: tenant._id, date: { $gte: since } } },
          {
            $group: {
              _id: { year: { $year: "$date" }, month: { $month: "$date" } },
              count: { $sum: 1 },
            },
          },
          { $sort: { "_id.year": 1, "_id.month": 1 } },
        ]),
        ServiceFact.aggregate([
          { $match: { tenantId: tenant._id, status: "executed", providerId: { $ne: null } } },
          { $group: { _id: "$providerId", count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 5 },
          { $lookup: { from: "providers", localField: "_id", foreignField: "_id", as: "provider" } },
          { $unwind: "$provider" },
          { $project: { _id: 0, providerId: "$_id", name: "$provider.name", count: 1 } },
        ]),
        ServiceFact.aggregate([
          { $match: { tenantId: tenant._id, status: "executed" } },
          {
            $group: {
              _id: "$clientId",
              profit: { $sum: "$profit" },
            },
          },
          { $sort: { profit: -1 } },
          { $limit: 5 },
          { $lookup: { from: "clients", localField: "_id", foreignField: "_id", as: "client" } },
          { $unwind: "$client" },
          { $project: { _id: 0, clientId: "$_id", name: "$client.name", profit: 1 } },
        ]),
      ])

      const counts: Record<string, number> = {
        scheduled: 0,
        confirmed: 0,
        in_execution: 0,
        executed: 0,
        canceled: 0,
        rescheduled: 0,
      }
      for (const row of statusCounts) counts[row._id] = row.count

      const pending = counts.scheduled + counts.confirmed + counts.in_execution
      const upcoming = await ServiceFact.countDocuments({
        tenantId: tenant._id,
        date: { $gte: startOfTenantToday(timeZone) },
        status: { $ne: "canceled" },
      })

      const revenue = totals[0]?.revenue ?? 0
      const costs = totals[0]?.costs ?? 0

      return NextResponse.json({
        counts: { ...counts, pending, upcoming },
        revenue,
        costs,
        profit: totals[0]?.profit ?? 0,
        monthlyRevenue: monthlyRevenue.map((m) => ({ year: m._id.year, month: m._id.month, revenue: m.revenue })),
        servicesPerMonth: servicesPerMonth.map((m) => ({ year: m._id.year, month: m._id.month, count: m.count })),
        mostActiveProviders: topProviders,
        mostProfitableClients: topClients,
      })
    } catch (error) {
      console.error("Error building dashboard:", error)
      return NextResponse.json({ error: "Failed to build dashboard" }, { status: 500 })
    }
  })
}
