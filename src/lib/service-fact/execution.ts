import type mongoose from "mongoose"
import ServiceFact, { type ServiceFactPaymentStatus, type ServiceFactStatus } from "@/models/ServiceFact"
import { recordAppointmentExecution } from "@/lib/ledger"

export interface ExecutableFact {
  _id: mongoose.Types.ObjectId
  clientId?: mongoose.Types.ObjectId | undefined
  status: ServiceFactStatus
  paymentStatus: ServiceFactPaymentStatus
}

export interface ExecuteServiceFactInput {
  tenantId: mongoose.Types.ObjectId
  fact: ExecutableFact
  providerId?: mongoose.Types.ObjectId | undefined
  totals: { totalToCharge: number; totalProviderPayment: number }
  set?: Record<string, unknown>
  unset?: Record<string, "">
  revert?: { set?: Record<string, unknown>; unset?: Record<string, ""> }
}

interface PersistedFact {
  toObject(): Record<string, unknown>
}

export type ExecuteServiceFactResult =
  | { outcome: "executed"; updated: PersistedFact; ledgerRecorded: boolean }
  | { outcome: "conflict" }
  | { outcome: "ledger_failed" }

// The first transition to "executed" is money-moving: it is persisted behind a
// compare-and-set on executedAt so only one concurrent caller books the ledger,
// and it is reverted if the ledger write fails.
export async function executeServiceFact(input: ExecuteServiceFactInput): Promise<ExecuteServiceFactResult> {
  const { tenantId, fact, providerId, totals } = input
  const executedAt = new Date()
  const set = { ...input.set, status: "executed", paymentStatus: "open", executedAt }
  const unset = input.unset ?? {}

  const updated = await ServiceFact.findOneAndUpdate(
    { _id: fact._id, tenantId, executedAt: null },
    { $set: set, ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}) },
    { new: true }
  )
  if (!updated) return { outcome: "conflict" }

  if (totals.totalToCharge <= 0 && totals.totalProviderPayment <= 0) {
    return { outcome: "executed", updated, ledgerRecorded: false }
  }

  try {
    await recordAppointmentExecution(tenantId, {
      _id: fact._id,
      clientId: fact.clientId,
      providerId,
      clientCharge: totals.totalToCharge,
      providerPayment: totals.totalProviderPayment,
      referenceType: "service_fact",
    })
  } catch (ledgerError) {
    console.error("Ledger write failed, reverting execution:", ledgerError)
    await ServiceFact.findOneAndUpdate(
      { _id: fact._id, tenantId, executedAt },
      {
        $set: { ...input.revert?.set, status: fact.status, paymentStatus: fact.paymentStatus },
        $unset: { ...input.revert?.unset, executedAt: "" },
      }
    )
    return { outcome: "ledger_failed" }
  }

  return { outcome: "executed", updated, ledgerRecorded: true }
}
