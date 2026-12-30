import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import FinancialAccount from "@/models/FinancialAccount"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

// FR-013/FR-014/FR-029: "When a client payment is received / a provider is
// paid, the status changes from Open (or Overdue) to Paid." Supports partial
// payments — an optional `amount` in the body settles only that much of the
// transaction; omitting it settles the full remaining balance (the original,
// still-supported behavior).
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ accountId: string; transactionId: string }> }
) {
  const { accountId, transactionId } = await params
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      await connectDB()

      const account = await FinancialAccount.findOne({ _id: accountId, tenantId: tenant._id })
      if (!account) {
        return NextResponse.json({ error: "Account not found" }, { status: 404 })
      }

      const transaction = account.transactions.id(transactionId)
      if (!transaction) {
        return NextResponse.json({ error: "Transaction not found" }, { status: 404 })
      }
      if (transaction.status === "paid") {
        return NextResponse.json({ error: "Transaction is already paid" }, { status: 400 })
      }

      const body = await req.json().catch(() => ({}))
      const { amount } = body as { amount?: number }

      const remaining = transaction.amount - transaction.amountPaid
      const settleAmount = amount === undefined ? remaining : amount

      if (typeof settleAmount !== "number" || settleAmount <= 0) {
        return NextResponse.json({ error: "amount must be a positive number" }, { status: 400 })
      }
      if (settleAmount > remaining + 0.01) {
        return NextResponse.json({ error: `amount exceeds the remaining balance of ${remaining.toFixed(2)}` }, { status: 400 })
      }

      transaction.amountPaid += settleAmount
      account.balance -= settleAmount

      const fullySettled = transaction.amountPaid >= transaction.amount - 0.01
      if (fullySettled) {
        transaction.status = "paid"
        transaction.paidAt = new Date()
      }

      await account.save()

      await logAction({
        tenantId: tenant._id,
        userId: user.id,
        action: "financial_transaction",
        entity: "FinancialAccount",
        entityId: account._id,
        oldData: { amountPaid: transaction.amountPaid - settleAmount },
        newData: { amountPaid: transaction.amountPaid, settleAmount, status: transaction.status },
      })

      return NextResponse.json({ account: account.toObject() })
    } catch (error) {
      console.error("Error settling transaction:", error)
      return NextResponse.json({ error: "Failed to settle transaction" }, { status: 500 })
    }
  })
}
