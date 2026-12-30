import { NextRequest, NextResponse } from "next/server"
import { withApiKey } from "@/middleware/api-key"
import { Provider } from "@/models/Provider"
import { ProviderCreateSchema } from "@/types/api"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withApiKey(request, async (_req, tenant, _apiKeyCtx) => {
    try {
      const provider = await Provider.findOne({ _id: id, tenantId: tenant._id }).lean()

      if (!provider) {
        return NextResponse.json({ error: "Provider not found" }, { status: 404 })
      }

      const p: any = provider
      const mapped = {
        _id: (p._id as string).toString(),
        name: p.name,
        document: p.document,
        email: p.email,
        phone: p.phone,
        isActive: p.isActive,
        createdAt: (p.createdAt as Date).toISOString(),
        updatedAt: (p.updatedAt as Date).toISOString(),
      }

      return NextResponse.json(mapped)
    } catch (error) {
      console.error("Error fetching provider:", error)
      return NextResponse.json({ error: "Failed to fetch provider" }, { status: 500 })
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
      
      const validation = ProviderCreateSchema.partial().safeParse(body)
      if (!validation.success) {
        return NextResponse.json(
          { error: "Validation error", details: validation.error.issues },
          { status: 400 }
        )
      }

      const data = validation.data

      const updated = await Provider.findOneAndUpdate(
        { _id: id, tenantId: tenant._id },
        { ...data },
        { new: true }
      )

      if (!updated) {
        return NextResponse.json({ error: "Provider not found" }, { status: 404 })
      }

      return NextResponse.json({ _id: updated._id.toString() })
    } catch (error) {
      console.error("Error updating provider:", error)
      return NextResponse.json({ error: "Failed to update provider" }, { status: 500 })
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
      const updated = await Provider.findOneAndUpdate(
        { _id: id, tenantId: tenant._id },
        { isActive: false },
        { new: true }
      )

      if (!updated) {
        return NextResponse.json({ error: "Provider not found" }, { status: 404 })
      }

      return NextResponse.json({ success: true })
    } catch (error) {
      console.error("Error deleting provider:", error)
      return NextResponse.json({ error: "Failed to delete provider" }, { status: 500 })
    }
  })
}
