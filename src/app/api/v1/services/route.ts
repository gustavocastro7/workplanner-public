import { NextRequest, NextResponse } from "next/server"
import { withApiKey } from "@/middleware/api-key"
import Service from "@/models/Service"
import { PaginationQuerySchema, ServiceCreateSchema } from "@/types/api"

export async function GET(request: NextRequest) {
  return withApiKey(request, async (req, tenant, _apiKeyCtx) => {
    try {
      const url = new URL(req.url)
      
      const paginationParams = {
        limit: url.searchParams.get("limit") || undefined,
        offset: url.searchParams.get("offset") || undefined,
        sort: url.searchParams.get("sort") || undefined,
      }
      
      const pagination = PaginationQuerySchema.safeParse(paginationParams)
      if (!pagination.success) {
        return NextResponse.json(
          { error: "Invalid pagination parameters", details: pagination.error.issues },
          { status: 400 }
        )
      }

      const { limit, offset, sort } = pagination.data

      const query: Record<string, any> = { tenantId: tenant._id }

      const isActive = url.searchParams.get("isActive")
      if (isActive !== null) query.isActive = isActive === "true"
      
      const category = url.searchParams.get("category")
      if (category) query.category = category

      let sortObj: Record<string, 1 | -1> = { createdAt: -1 }
      if (sort) {
        const isDesc = sort.startsWith("-")
        const field = isDesc ? sort.substring(1) : sort
        sortObj = { [field]: isDesc ? -1 : 1 }
      }

      const [services, total] = await Promise.all([
        Service.find(query).sort(sortObj as any).skip(offset).limit(limit).lean(),
        Service.countDocuments(query),
      ])

      const mapped = services.map((s: any) => ({
        _id: (s._id as string).toString(),
        name: s.name,
        category: s.category,
        description: s.description,
        estimatedDuration: s.estimatedDuration,
        isActive: s.isActive,
        createdAt: (s.createdAt as Date).toISOString(),
        updatedAt: (s.updatedAt as Date).toISOString(),
      }))

      return NextResponse.json({ services: mapped, total, limit, offset })
    } catch (error) {
      console.error("Error listing services:", error)
      return NextResponse.json({ error: "Failed to list services" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withApiKey(request, async (req, tenant, _apiKeyCtx) => {
    try {
      const body = await req.json()
      
      const validation = ServiceCreateSchema.safeParse(body)
      if (!validation.success) {
        return NextResponse.json(
          { error: "Validation error", details: validation.error.issues },
          { status: 400 }
        )
      }

      const data = validation.data

      const service = await Service.create({
        tenantId: tenant._id,
        name: data.name,
        category: data.category,
        description: data.description,
        estimatedDuration: data.estimatedDuration,
        isActive: data.isActive,
      })

      return NextResponse.json({ _id: service._id.toString() }, { status: 201 })
    } catch (error) {
      console.error("Error creating service:", error)
      return NextResponse.json({ error: "Failed to create service" }, { status: 500 })
    }
  })
}
