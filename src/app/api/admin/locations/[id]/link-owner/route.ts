import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Location from "@/models/Location"
import { linkUserToTenant } from "@/lib/user-linking"
import { NextRequest, NextResponse } from "next/server"

// FR-025/FR-034: on-ramp for a property owner to log in and see this
// location's history/upcoming services — creates or attaches a User account
// with role "owner" for this tenant and links it via Location.ownerUserId.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const location = await Location.findOne({ _id: id, tenantId: tenant._id })
      if (!location) {
        return NextResponse.json({ error: "Location not found" }, { status: 404 })
      }

      const body = await req.json()
      const { name, email, password } = body
      if (!email || !name) {
        return NextResponse.json({ error: "name and email are required" }, { status: 400 })
      }

      const { user, created } = await linkUserToTenant({
        tenantId: tenant._id,
        role: "owner",
        name,
        email,
        password,
      })

      location.ownerUserId = user._id
      await location.save()

      return NextResponse.json({ userId: user._id, created })
    } catch (error) {
      console.error("Error linking location owner:", error)
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to link owner" },
        { status: 400 }
      )
    }
  })
}
