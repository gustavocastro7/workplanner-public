import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Location from "@/models/Location"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const { searchParams } = new URL(req.url)
      const page = parseInt(searchParams.get("page") || "1")
      const limit = parseInt(searchParams.get("limit") || "10")
      const clientId = searchParams.get("clientId")
      const search = searchParams.get("search") || ""

      const query: Record<string, unknown> = { tenantId: tenant._id }

      if (clientId) {
        query.clientId = clientId
      }

      if (search) {
        query.$or = [
          { name: { $regex: search, $options: "i" } },
          { address: { $regex: search, $options: "i" } },
          { city: { $regex: search, $options: "i" } },
        ]
      }

      const locations = await Location.find(query)
        .populate("clientId", "name")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()

      const total = await Location.countDocuments(query)

      return NextResponse.json({
        locations,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      })
    } catch (error) {
      console.error("Error fetching locations:", error)
      return NextResponse.json({ error: "Failed to fetch locations" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const body = await req.json()
      const { clientId, name, address, city, state, zip, coordinates, contactName, contactPhone, notes, ownerUserId } = body

      if (!clientId || !name) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 })
      }

      const location = await Location.create({
        tenantId: tenant._id,
        clientId,
        name,
        address,
        city,
        state,
        zip,
        coordinates,
        contactName,
        contactPhone,
        notes,
        ownerUserId: ownerUserId || undefined,
      })

      return NextResponse.json(location, { status: 201 })
    } catch (error) {
      console.error("Error creating location:", error)
      return NextResponse.json({ error: "Failed to create location" }, { status: 500 })
    }
  })
}