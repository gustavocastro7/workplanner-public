import { NextRequest, NextResponse } from "next/server"
import { withApiKey } from "@/middleware/api-key"
import Client from "@/models/Client"
import { PaginationQuerySchema, ClientCreateSchema } from "@/types/api"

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

      const status = url.searchParams.get("status")
      if (status) query.status = status

      const search = url.searchParams.get("search")
      if (search) {
        query.name = { $regex: search, $options: "i" }
      }

      let sortObj: Record<string, 1 | -1> = { createdAt: -1 }
      if (sort) {
        const isDesc = sort.startsWith("-")
        const field = isDesc ? sort.substring(1) : sort
        sortObj = { [field]: isDesc ? -1 : 1 }
      }

      const [clients, total] = await Promise.all([
        Client.find(query).sort(sortObj as any).skip(offset).limit(limit).lean(),
        Client.countDocuments(query),
      ])

      const mapped = clients.map((c: any) => ({
        _id: (c._id as string).toString(),
        name: c.name,
        businessName: c.businessName,
        document: c.document,
        email: c.email,
        phone: c.phone,
        status: c.status,
        createdAt: (c.createdAt as Date).toISOString(),
        updatedAt: (c.updatedAt as Date).toISOString(),
      }))

      return NextResponse.json({ clients: mapped, total, limit, offset })
    } catch (error) {
      console.error("Error listing clients:", error)
      return NextResponse.json({ error: "Failed to list clients" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withApiKey(request, async (req, tenant, _apiKeyCtx) => {
    try {
      const body = await req.json()
      
      const validation = ClientCreateSchema.safeParse(body)
      if (!validation.success) {
        return NextResponse.json(
          { error: "Validation error", details: validation.error.issues },
          { status: 400 }
        )
      }

      const data = validation.data

      const client = await Client.create({
        tenantId: tenant._id,
        name: data.name,
        businessName: data.businessName,
        document: data.document,
        email: data.email,
        phone: data.phone,
        status: data.status,
        notes: data.notes,
      })

      return NextResponse.json({ _id: client._id.toString() }, { status: 201 })
    } catch (error) {
      console.error("Error creating client:", error)
      return NextResponse.json({ error: "Failed to create client" }, { status: 500 })
    }
  })
}
