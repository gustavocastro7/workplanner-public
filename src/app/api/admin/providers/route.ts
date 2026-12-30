import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { Provider } from "@/models/Provider"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const { searchParams } = new URL(req.url)
      const page = parseInt(searchParams.get("page") || "1")
      const limit = parseInt(searchParams.get("limit") || "10")
      const search = searchParams.get("search") || ""
      const isActive = searchParams.get("isActive")

      const query: Record<string, unknown> = { tenantId: tenant._id }

      if (search) {
        query.$or = [
          { name: { $regex: search, $options: "i" } },
          { email: { $regex: search, $options: "i" } },
          { document: { $regex: search, $options: "i" } },
        ]
      }

      if (isActive !== null) {
        query.isActive = isActive === "true"
      }

      const providers = await Provider.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()

      const total = await Provider.countDocuments(query)

      return NextResponse.json({
        providers,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      })
    } catch (error) {
      console.error("Error fetching providers:", error)
      return NextResponse.json({ error: "Failed to fetch providers" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const body = await req.json()
      const { name, document, email, phone, pixKey, bank, agency, account } = body

      if (!name) {
        return NextResponse.json({ error: "Name is required" }, { status: 400 })
      }

      const provider = await Provider.create({
        tenantId: tenant._id,
        name,
        document,
        email,
        phone,
        pixKey,
        bank,
        agency,
        account,
        isActive: true,
      })

      return NextResponse.json(provider, { status: 201 })
    } catch (error) {
      console.error("Error creating provider:", error)
      return NextResponse.json({ error: "Failed to create provider" }, { status: 500 })
    }
  })
}
