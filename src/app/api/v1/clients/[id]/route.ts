import { NextRequest, NextResponse } from "next/server"
import { withApiKey } from "@/middleware/api-key"
import Client from "@/models/Client"
import Location from "@/models/Location"
import { ClientCreateSchema } from "@/types/api"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withApiKey(request, async (_req, tenant, _apiKeyCtx) => {
    try {
      const client = await Client.findOne({ _id: id, tenantId: tenant._id }).lean()

      if (!client) {
        return NextResponse.json({ error: "Client not found" }, { status: 404 })
      }

      const c: any = client
      const mapped = {
        _id: (c._id as string).toString(),
        name: c.name,
        businessName: c.businessName,
        document: c.document,
        email: c.email,
        phone: c.phone,
        status: c.status,
        createdAt: (c.createdAt as Date).toISOString(),
        updatedAt: (c.updatedAt as Date).toISOString(),
      }

      return NextResponse.json(mapped)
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
  return withApiKey(request, async (req, tenant, _apiKeyCtx) => {
    try {
      const body = await req.json()
      
      const validation = ClientCreateSchema.partial().safeParse(body)
      if (!validation.success) {
        return NextResponse.json(
          { error: "Validation error", details: validation.error.issues },
          { status: 400 }
        )
      }

      const data = validation.data

      const updated = await Client.findOneAndUpdate(
        { _id: id, tenantId: tenant._id },
        { ...data },
        { new: true }
      )

      if (!updated) {
        return NextResponse.json({ error: "Client not found" }, { status: 404 })
      }

      return NextResponse.json({ _id: updated._id.toString() })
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
  return withApiKey(request, async (_req, tenant, _apiKeyCtx) => {
    try {
      const deleted = await Client.findOneAndDelete({ _id: id, tenantId: tenant._id })

      if (!deleted) {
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
