import mongoose from "mongoose"
import FinancialAccount from "@/models/FinancialAccount"

const DEFAULT_DUE_DAYS = 30

interface AppointmentForLedger {
  _id: unknown
  clientId: unknown
  providerId?: unknown
  clientCharge: number
  providerPayment: number
  referenceType?: "appointment" | "service_fact"
}

// FR-013/FR-014/FR-029: executing an appointment creates a receivable
// (client owes the company) and, if a provider is assigned, a payable (the
// company owes the provider). Both are "debit" entries against the owner's
// running balance, open until reconciled via markTransactionPaid.
export async function recordAppointmentExecution(tenantId: unknown, appointment: AppointmentForLedger) {
  const dueDate = new Date()
  dueDate.setDate(dueDate.getDate() + DEFAULT_DUE_DAYS)

  const results: { clientAccountId?: unknown; providerAccountId?: unknown } = {}
  const clientTransactionId = new mongoose.Types.ObjectId()
  let clientAccount: { _id: unknown } | null = null

  if (appointment.clientCharge > 0) {
    const account = await FinancialAccount.findOneAndUpdate(
      { tenantId, ownerId: appointment.clientId, type: "client" },
      {
        $setOnInsert: { tenantId, ownerId: appointment.clientId, type: "client" },
        $push: {
          transactions: {
            _id: clientTransactionId,
            type: "debit",
            amount: appointment.clientCharge,
            description: "Service charge",
            referenceId: appointment._id,
            referenceType: appointment.referenceType ?? "service_fact",
            status: "open",
            dueDate,
          },
        },
        $inc: { balance: appointment.clientCharge },
      },
      { upsert: true, new: true }
    )
    clientAccount = account
    results.clientAccountId = account._id
  }

  if (appointment.providerId && appointment.providerPayment > 0) {
    try {
      const providerAccount = await FinancialAccount.findOneAndUpdate(
        { tenantId, ownerId: appointment.providerId, type: "provider" },
        {
          $setOnInsert: { tenantId, ownerId: appointment.providerId, type: "provider" },
          $push: {
            transactions: {
              type: "debit",
              amount: appointment.providerPayment,
              description: "Service payment owed",
              referenceId: appointment._id,
              referenceType: appointment.referenceType ?? "service_fact",
              status: "open",
              dueDate,
            },
          },
          $inc: { balance: appointment.providerPayment },
        },
        { upsert: true, new: true }
      )
      results.providerAccountId = providerAccount._id
    } catch (error) {
      // The two account writes cannot share a transaction through the mocked
      // driver surface, so undo the client entry instead of leaving a one-sided
      // booking that a retry would duplicate.
      if (clientAccount) {
        await FinancialAccount.updateOne(
          { _id: clientAccount._id },
          {
            $pull: { transactions: { _id: clientTransactionId } },
            $inc: { balance: -appointment.clientCharge },
          }
        )
      }
      throw error
    }
  }

  return results
}

// FR-004(acceptance)/FR-013/FR-014: overdue status is derived from dueDate,
// applied lazily on read since there is no background scheduler yet.
export async function markOverdueTransactions(tenantId: unknown) {
  const now = new Date()
  await FinancialAccount.updateMany(
    { tenantId, "transactions.status": "open", "transactions.dueDate": { $lt: now } },
    { $set: { "transactions.$[elem].status": "overdue" } },
    { arrayFilters: [{ "elem.status": "open", "elem.dueDate": { $lt: now } }] }
  )
}
