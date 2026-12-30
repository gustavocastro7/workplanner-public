import { connectDB } from "@/lib/db"
import Service from "@/models/Service"
import { NextRequest, NextResponse } from "next/server"
import { withTenantIsolation } from "@/middleware/tenant"

export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const { searchParams } = new URL(req.url)
      const page = Number(searchParams.get("page")) || 1
      const limit = Number(searchParams.get("limit")) || 20
      const category = searchParams.get("category")
      const isActive = searchParams.get("isActive")

      const query: Record<string, unknown> = { tenantId: tenant._id }
      if (category) query.category = category
      if (isActive !== null) query.isActive = isActive === "true"

      const services = await Service.find(query)
        .sort({ category: 1, name: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()

      const total = await Service.countDocuments(query)

      return NextResponse.json({ services, total, page, totalPages: Math.ceil(total / limit) })
    } catch (error) {
      console.error("Error fetching services:", error)
      return NextResponse.json({ error: "Failed to fetch services" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const body = await req.json()
      const { name, category, description, estimatedDuration, defaultPrice, requiresLocation } = body

      if (!name || !category || !estimatedDuration || defaultPrice === undefined || defaultPrice === null) {
        return NextResponse.json(
          { error: "Name, category, estimated duration, and default price are required" },
          { status: 400 }
        )
      }
      if (defaultPrice < 0) {
        return NextResponse.json({ error: "defaultPrice must not be negative" }, { status: 400 })
      }

      const service = await Service.create({
        tenantId: tenant._id,
        name,
        category,
        description,
        estimatedDuration,
        defaultPrice,
        isActive: true,
        requiresLocation: requiresLocation !== false,
      })

      return NextResponse.json(service, { status: 201 })
    } catch (error) {
      console.error("Error creating service:", error)
      return NextResponse.json({ error: "Failed to create service" }, { status: 500 })
    }
  })
}