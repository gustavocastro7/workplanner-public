import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Client from "@/models/Client"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const { searchParams } = new URL(req.url)
      const page = parseInt(searchParams.get("page") || "1")
      const limit = parseInt(searchParams.get("limit") || "10")
      const search = searchParams.get("search") || ""
      const status = searchParams.get("status")

      const query: Record<string, unknown> = { tenantId: tenant._id }

      if (search) {
        query.$or = [
          { name: { $regex: search, $options: "i" } },
          { businessName: { $regex: search, $options: "i" } },
          { email: { $regex: search, $options: "i" } },
        ]
      }

      if (status) {
        query.status = status
      }

      const clients = await Client.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()

      const total = await Client.countDocuments(query)

      return NextResponse.json({
        clients,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      })
    } catch (error) {
      console.error("Error fetching clients:", error)
      return NextResponse.json({ error: "Failed to fetch clients" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const body = await req.json()
      const { name, businessName, document, email, phone, notes } = body

      if (!name) {
        return NextResponse.json({ error: "Name is required" }, { status: 400 })
      }

      if (name) {
        const existingClientName = await Client.findOne({ tenantId: tenant._id, name })
        if (existingClientName) {
          return NextResponse.json({ error: "Client with this name already exists" }, { status: 400 })
        }
      }

      if (email) {
        const existingClient = await Client.findOne({ tenantId: tenant._id, email })
        if (existingClient) {
          return NextResponse.json({ error: "Client with this email already exists" }, { status: 400 })
        }
      }

      const client = await Client.create({
        tenantId: tenant._id,
        name,
        businessName,
        document,
        email,
        phone,
        notes,
        status: "active",
      })

      return NextResponse.json(client, { status: 201 })
    } catch (error) {
      console.error("Error creating client:", error)
      return NextResponse.json({ error: "Failed to create client" }, { status: 500 })
    }
  })
}