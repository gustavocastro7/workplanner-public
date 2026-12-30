import { NextRequest, NextResponse } from "next/server"
import { withApiKey } from "@/middleware/api-key"
import FinancialAccount from "@/models/FinancialAccount"
import { PaginationQuerySchema } from "@/types/api"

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

      const type = url.searchParams.get("type")
      if (type) query.type = type

      const status = url.searchParams.get("status")
      if (status) query.status = status

      const from = url.searchParams.get("from")
      const to = url.searchParams.get("to")
      if (from || to) {
        query.dueDate = {}
        if (from) query.dueDate.$gte = new Date(from)
        if (to) query.dueDate.$lte = new Date(to)
      }

      let sortObj: Record<string, 1 | -1> = { createdAt: -1 }
      if (sort) {
        const isDesc = sort.startsWith("-")
        const field = isDesc ? sort.substring(1) : sort
        sortObj = { [field]: isDesc ? -1 : 1 }
      }

      const [transactions, total, summaryData] = await Promise.all([
        FinancialAccount.find(query).sort(sortObj as any).skip(offset).limit(limit).lean(),
        FinancialAccount.countDocuments(query),
        FinancialAccount.aggregate([
          { $match: { ...query, status: { $ne: "paid" } } },
          {
            $group: {
              _id: "$type",
              total: { $sum: "$amount" }
            }
          }
        ]),
      ])

      const mapped = transactions.map((t: any) => ({
        _id: (t._id as string).toString(),
        type: t.type,
        clientId: t.clientId?.toString() || null,
        providerId: t.providerId?.toString() || null,
        amount: t.amount,
        status: t.status,
        dueDate: (t.dueDate as Date).toISOString(),
        paidAt: t.paidAt ? (t.paidAt as Date).toISOString() : null,
        description: t.description,
        createdAt: (t.createdAt as Date).toISOString(),
        updatedAt: (t.updatedAt as Date).toISOString(),
      }))

      let totalReceivable = 0
      let totalPayable = 0
      for (const item of summaryData) {
        if (item._id === "receivable") totalReceivable = item.total
        if (item._id === "payable") totalPayable = item.total
      }

      return NextResponse.json({
        transactions: mapped,
        total,
        limit,
        offset,
        summary: {
          totalReceivable,
          totalPayable,
          totalOverdue: 0, // Simplified for API
        }
      })
    } catch (error) {
      console.error("Error listing financial transactions:", error)
      return NextResponse.json({ error: "Failed to list transactions" }, { status: 500 })
    }
  })
}
