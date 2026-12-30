import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Location from "@/models/Location"
import { NextRequest, NextResponse } from "next/server"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const location = await Location.findOne({ _id: id, tenantId: tenant._id })
        .populate("clientId", "name email")
        .lean()

      if (!location) {
        return NextResponse.json({ error: "Location not found" }, { status: 404 })
      }

      return NextResponse.json(location)
    } catch (error) {
      console.error("Error fetching location:", error)
      return NextResponse.json({ error: "Failed to fetch location" }, { status: 500 })
    }
  })
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const body = await req.json()
      const { name, address, city, state, zip, coordinates, contactName, contactPhone, notes } = body

      const location = await Location.findOneAndUpdate(
        { _id: id, tenantId: tenant._id },
        { name, address, city, state, zip, coordinates, contactName, contactPhone, notes },
        { new: true, runValidators: true }
      )

      if (!location) {
        return NextResponse.json({ error: "Location not found" }, { status: 404 })
      }

      return NextResponse.json(location)
    } catch (error) {
      console.error("Error updating location:", error)
      return NextResponse.json({ error: "Failed to update location" }, { status: 500 })
    }
  })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const location = await Location.findOneAndDelete({ _id: id, tenantId: tenant._id })

      if (!location) {
        return NextResponse.json({ error: "Location not found" }, { status: 404 })
      }

      return NextResponse.json({ success: true })
    } catch (error) {
      console.error("Error deleting location:", error)
      return NextResponse.json({ error: "Failed to delete location" }, { status: 500 })
    }
  })
}