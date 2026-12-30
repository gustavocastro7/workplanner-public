import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import ClientServicePrice from "@/models/ClientServicePrice"
import { NextRequest, NextResponse } from "next/server"

// FR-004: company admins set a different price per client for the same service.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const prices = await ClientServicePrice.find({ clientId: id, tenantId: tenant._id })
        .populate("serviceId", "name category")
        .lean()

      return NextResponse.json({ prices })
    } catch (error) {
      console.error("Error fetching client prices:", error)
      return NextResponse.json({ error: "Failed to fetch client prices" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const body = await req.json()
      const { serviceId, price } = body

      if (!serviceId || price === undefined || price === null) {
        return NextResponse.json({ error: "serviceId and price are required" }, { status: 400 })
      }
      if (price < 0) {
        return NextResponse.json({ error: "price must not be negative" }, { status: 400 })
      }

      const clientServicePrice = await ClientServicePrice.findOneAndUpdate(
        { tenantId: tenant._id, clientId: id, serviceId },
        { tenantId: tenant._id, clientId: id, serviceId, price },
        { new: true, upsert: true, runValidators: true }
      )

      return NextResponse.json(clientServicePrice, { status: 201 })
    } catch (error) {
      console.error("Error setting client price:", error)
      return NextResponse.json({ error: "Failed to set client price" }, { status: 500 })
    }
  })
}
