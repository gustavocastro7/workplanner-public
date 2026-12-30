import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { Provider } from "@/models/Provider"
import ServiceFact from "@/models/ServiceFact"
import { toProviderFact } from "@/lib/service-fact/provider-view"
import { addDays, addMonths, addYears, startOfTenantToday, tenantTimezone } from "@/lib/timezone"
import { NextRequest, NextResponse } from "next/server"

type ViewMode = "today" | "week" | "upcoming" | "month"

const END_OF_DAY_MS = 24 * 60 * 60 * 1000 - 1

// D-010: "today" is the tenant's calendar day. Deriving it from the server
// clock puts providers in UTC-offset zones on the wrong day for part of every
// evening.
function getRange(view: ViewMode, timeZone: string) {
  const from = startOfTenantToday(timeZone)
  let lastDay = from

  if (view === "week") {
    lastDay = addDays(from, 7)
  } else if (view === "month") {
    lastDay = addMonths(from, 1)
  } else if (view === "upcoming") {
    lastDay = addYears(from, 5) // open-ended
  }

  return { from, to: new Date(lastDay.getTime() + END_OF_DAY_MS) }
}

// FR-011: providers only ever see their own service facts — resolved via the
// Provider record linked to the logged-in User (Provider.userId), scoped to
// their active tenant/workspace.
export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      await connectDB()

      const provider = await Provider.findOne({ userId: user.id, tenantId: tenant._id })
      if (!provider) {
        return NextResponse.json({ error: "No provider profile linked to this account for this workspace" }, { status: 403 })
      }

      const { searchParams } = new URL(req.url)
      const view = (searchParams.get("view") as ViewMode) || "today"
      const { from, to } = getRange(view, tenantTimezone(tenant))

      const facts = await ServiceFact.find({
        tenantId: tenant._id,
        providerId: provider._id,
        date: { $gte: from, $lte: to },
      })
        .populate("locationId", "coordinates")
        .sort({ date: 1, startTime: 1 })
        .lean()

      return NextResponse.json({ facts: facts.map(toProviderFact) })
    } catch (error) {
      console.error("Error fetching provider service facts:", error)
      return NextResponse.json({ error: "Failed to fetch service facts" }, { status: 500 })
    }
  })
}
