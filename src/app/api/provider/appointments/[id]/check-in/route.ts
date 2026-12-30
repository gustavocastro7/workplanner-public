import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { Provider } from "@/models/Provider"
import ServiceFact from "@/models/ServiceFact"
import Location from "@/models/Location"
import { logAction } from "@/lib/audit"
import { haversineDistance } from "@/lib/geo"
import { NextRequest, NextResponse } from "next/server"

const CHECK_IN_RANGE_M = 100

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      await connectDB()

      const provider = await Provider.findOne({ userId: user.id, tenantId: tenant._id })
      if (!provider) {
        return NextResponse.json({ error: "No provider profile linked to this account for this workspace" }, { status: 403 })
      }

      const fact = await ServiceFact.findOne({ _id: id, tenantId: tenant._id })
      if (!fact) {
        return NextResponse.json({ error: "Service fact not found" }, { status: 404 })
      }
      if (!fact.providerId || fact.providerId.toString() !== provider._id.toString()) {
        return NextResponse.json({ error: "This service fact is not assigned to you" }, { status: 403 })
      }

      if (fact.checkedInAt) {
        return NextResponse.json({ error: "Already checked in" }, { status: 400 })
      }

      const body = await req.json()
      const { lat, lng, accuracy } = body

      if (typeof lat !== "number" || typeof lng !== "number" || typeof accuracy !== "number") {
        return NextResponse.json({ error: "Invalid GPS data" }, { status: 400 })
      }
      if (lat < -90 || lat > 90 || lng < -180 || lng > 180 || accuracy <= 0) {
        return NextResponse.json({ error: "Invalid GPS coordinates" }, { status: 400 })
      }

      const location = fact.locationId
        ? await Location.findOne({ _id: fact.locationId, tenantId: tenant._id })
        : null
      if (location?.coordinates) {
        const distance = haversineDistance(lat, lng, location.coordinates.lat, location.coordinates.lng)
        if (distance > CHECK_IN_RANGE_M) {
          return NextResponse.json(
            { error: `Muito longe do local (distância: ${Math.round(distance)}m)` },
            { status: 400 },
          )
        }
      }

      fact.checkedInAt = new Date()
      fact.checkedInLocation = { lat, lng, accuracy }
      await fact.save()

      await logAction({
        tenantId: tenant._id,
        userId: user.id,
        action: "check_in",
        entity: "ServiceFact",
        entityId: fact._id,
        newData: { lat, lng, accuracy, hasCoordinates: !!location?.coordinates },
      })

      return NextResponse.json(fact.toObject())
    } catch (error) {
      console.error("Error checking in:", error)
      return NextResponse.json({ error: "Failed to check in" }, { status: 500 })
    }
  })
}
