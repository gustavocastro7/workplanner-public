import { NextRequest, NextResponse } from "next/server"
import { withApiKey } from "@/middleware/api-key"
import Service from "@/models/Service"
import { ServiceCreateSchema } from "@/types/api"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withApiKey(request, async (_req, tenant, _apiKeyCtx) => {
    try {
      const service = await Service.findOne({ _id: id, tenantId: tenant._id }).lean()

      if (!service) {
        return NextResponse.json({ error: "Service not found" }, { status: 404 })
      }

      const s: any = service
      const mapped = {
        _id: (s._id as string).toString(),
        name: s.name,
        category: s.category,
        description: s.description,
        estimatedDuration: s.estimatedDuration,
        isActive: s.isActive,
        createdAt: (s.createdAt as Date).toISOString(),
        updatedAt: (s.updatedAt as Date).toISOString(),
      }

      return NextResponse.json(mapped)
    } catch (error) {
      console.error("Error fetching service:", error)
      return NextResponse.json({ error: "Failed to fetch service" }, { status: 500 })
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
      
      const validation = ServiceCreateSchema.partial().safeParse(body)
      if (!validation.success) {
        return NextResponse.json(
          { error: "Validation error", details: validation.error.issues },
          { status: 400 }
        )
      }

      const data = validation.data

      const updated = await Service.findOneAndUpdate(
        { _id: id, tenantId: tenant._id },
        { ...data },
        { new: true }
      )

      if (!updated) {
        return NextResponse.json({ error: "Service not found" }, { status: 404 })
      }

      return NextResponse.json({ _id: updated._id.toString() })
    } catch (error) {
      console.error("Error updating service:", error)
      return NextResponse.json({ error: "Failed to update service" }, { status: 500 })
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
      const updated = await Service.findOneAndUpdate(
        { _id: id, tenantId: tenant._id },
        { isActive: false },
        { new: true }
      )

      if (!updated) {
        return NextResponse.json({ error: "Service not found" }, { status: 404 })
      }

      return NextResponse.json({ success: true })
    } catch (error) {
      console.error("Error deleting service:", error)
      return NextResponse.json({ error: "Failed to delete service" }, { status: 500 })
    }
  })
}
