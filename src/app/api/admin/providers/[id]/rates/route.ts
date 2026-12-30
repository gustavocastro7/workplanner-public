import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import ProviderServiceRate from "@/models/ProviderServiceRate"
import { NextRequest, NextResponse } from "next/server"

// FR-006: company admins set a different payment rate per provider for the same service.
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const rates = await ProviderServiceRate.find({ providerId: id, tenantId: tenant._id })
        .populate("serviceId", "name category")
        .lean()

      return NextResponse.json({ rates })
    } catch (error) {
      console.error("Error fetching provider rates:", error)
      return NextResponse.json({ error: "Failed to fetch provider rates" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const body = await req.json()
      const { serviceId, rate } = body

      if (!serviceId || rate === undefined || rate === null) {
        return NextResponse.json({ error: "serviceId and rate are required" }, { status: 400 })
      }
      if (rate < 0) {
        return NextResponse.json({ error: "rate must not be negative" }, { status: 400 })
      }

      const providerServiceRate = await ProviderServiceRate.findOneAndUpdate(
        { tenantId: tenant._id, providerId: id, serviceId },
        { tenantId: tenant._id, providerId: id, serviceId, rate },
        { new: true, upsert: true, runValidators: true }
      )

      return NextResponse.json(providerServiceRate, { status: 201 })
    } catch (error) {
      console.error("Error setting provider rate:", error)
      return NextResponse.json({ error: "Failed to set provider rate" }, { status: 500 })
    }
  })
}
