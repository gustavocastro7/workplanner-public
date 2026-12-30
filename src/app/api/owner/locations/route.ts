import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Location from "@/models/Location"
import { NextRequest, NextResponse } from "next/server"

// FR-025: a location owner sees only the locations linked to their account
// (Location.ownerUserId) within their active workspace/tenant.
export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      await connectDB()

      const locations = await Location.find({ tenantId: tenant._id, ownerUserId: user.id })
        .populate("clientId", "name")
        .lean()

      return NextResponse.json({ locations })
    } catch (error) {
      console.error("Error fetching owner locations:", error)
      return NextResponse.json({ error: "Failed to fetch locations" }, { status: 500 })
    }
  })
}
