import { NextRequest, NextResponse } from "next/server"
import { withApiKey } from "@/middleware/api-key"
import { Provider } from "@/models/Provider"
import { PaginationQuerySchema, ProviderCreateSchema } from "@/types/api"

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

      let sortObj: Record<string, 1 | -1> = { createdAt: -1 }
      if (sort) {
        const isDesc = sort.startsWith("-")
        const field = isDesc ? sort.substring(1) : sort
        sortObj = { [field]: isDesc ? -1 : 1 }
      }

      const [providers, total] = await Promise.all([
        Provider.find(query).sort(sortObj as any).skip(offset).limit(limit).lean(),
        Provider.countDocuments(query),
      ])

      const mapped = providers.map((p: any) => ({
        _id: (p._id as string).toString(),
        name: p.name,
        document: p.document,
        email: p.email,
        phone: p.phone,
        isActive: p.isActive,
        createdAt: (p.createdAt as Date).toISOString(),
        updatedAt: (p.updatedAt as Date).toISOString(),
      }))

      return NextResponse.json({ providers: mapped, total, limit, offset })
    } catch (error) {
      console.error("Error listing providers:", error)
      return NextResponse.json({ error: "Failed to list providers" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withApiKey(request, async (req, tenant, _apiKeyCtx) => {
    try {
      const body = await req.json()
      
      const validation = ProviderCreateSchema.safeParse(body)
      if (!validation.success) {
        return NextResponse.json(
          { error: "Validation error", details: validation.error.issues },
          { status: 400 }
        )
      }

      const data = validation.data

      const provider = await Provider.create({
        tenantId: tenant._id,
        name: data.name,
        document: data.document,
        email: data.email,
        phone: data.phone,
        isActive: data.isActive,
      })

      return NextResponse.json({ _id: provider._id.toString() }, { status: 201 })
    } catch (error) {
      console.error("Error creating provider:", error)
      return NextResponse.json({ error: "Failed to create provider" }, { status: 500 })
    }
  })
}
