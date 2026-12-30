import { NextRequest, NextResponse } from "next/server"
import { withApiKey } from "@/middleware/api-key"
import FinancialAccount from "@/models/FinancialAccount"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withApiKey(request, async (_req, tenant, _apiKeyCtx) => {
    try {
      const transaction = await FinancialAccount.findOne({ _id: id, tenantId: tenant._id }).lean()

      if (!transaction) {
        return NextResponse.json({ error: "Transaction not found" }, { status: 404 })
      }

      const t: any = transaction
      const mapped = {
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
      }

      return NextResponse.json(mapped)
    } catch (error) {
      console.error("Error fetching financial transaction:", error)
      return NextResponse.json({ error: "Failed to fetch transaction" }, { status: 500 })
    }
  })
}
