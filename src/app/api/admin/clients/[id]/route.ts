import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Client from "@/models/Client"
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

      const client = await Client.findOne({ _id: id, tenantId: tenant._id }).lean()

      if (!client) {
        return NextResponse.json({ error: "Client not found" }, { status: 404 })
      }

      const locations = await Location.find({ clientId: client._id, tenantId: tenant._id }).lean()

      return NextResponse.json({ ...client, locations })
    } catch (error) {
      console.error("Error fetching client:", error)
      return NextResponse.json({ error: "Failed to fetch client" }, { status: 500 })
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
      const { name, businessName, document, email, phone, status, notes } = body

      const client = await Client.findOneAndUpdate(
        { _id: id, tenantId: tenant._id },
        { name, businessName, document, email, phone, status, notes },
        { new: true, runValidators: true }
      )

      if (!client) {
        return NextResponse.json({ error: "Client not found" }, { status: 404 })
      }

      return NextResponse.json(client)
    } catch (error) {
      console.error("Error updating client:", error)
      return NextResponse.json({ error: "Failed to update client" }, { status: 500 })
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

      const client = await Client.findOneAndDelete({ _id: id, tenantId: tenant._id })

      if (!client) {
        return NextResponse.json({ error: "Client not found" }, { status: 404 })
      }

      await Location.deleteMany({ clientId: id, tenantId: tenant._id })

      return NextResponse.json({ success: true })
    } catch (error) {
      console.error("Error deleting client:", error)
      return NextResponse.json({ error: "Failed to delete client" }, { status: 500 })
    }
  })
}