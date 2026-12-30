import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Location from "@/models/Location"
import ServiceFact from "@/models/ServiceFact"
import { toOwnerFact } from "@/lib/service-fact/owner-view"
import { startOfTenantToday, tenantTimezone } from "@/lib/timezone"
import { NextRequest, NextResponse } from "next/server"

// FR-025: service history (past/executed) and upcoming scheduled services for
// the owner's linked locations only.
export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      await connectDB()

      const { searchParams } = new URL(req.url)
      const view = searchParams.get("view") === "history" ? "history" : "upcoming"

      const locations = await Location.find({ tenantId: tenant._id, ownerUserId: user.id }).select("_id").lean()
      const locationIds = locations.map((l) => l._id)

      if (locationIds.length === 0) {
        return NextResponse.json({ appointments: [] })
      }

      // D-010: split on the start of the tenant's current day. Comparing
      // against a mid-day timestamp would file today's own appointments under
      // history, since dates are stored at the day's UTC midnight.
      const today = startOfTenantToday(tenantTimezone(tenant))
      const query =
        view === "history"
          ? { tenantId: tenant._id, locationId: { $in: locationIds }, date: { $lt: today } }
          : { tenantId: tenant._id, locationId: { $in: locationIds }, date: { $gte: today }, status: { $ne: "canceled" } }

      const facts = await ServiceFact.find(query)
        .sort({ date: view === "history" ? -1 : 1 })
        .lean()

      return NextResponse.json({ appointments: facts.map(toOwnerFact) })
    } catch (error) {
      console.error("Error fetching owner appointments:", error)
      return NextResponse.json({ error: "Failed to fetch appointments" }, { status: 500 })
    }
  })
}
