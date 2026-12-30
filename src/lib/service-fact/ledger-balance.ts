export const REMOVABLE_REFERENCE_TYPES = ["appointment", "service_fact"] as const

export interface BalanceTransaction {
  type: "debit" | "credit"
  amount: number
  amountPaid?: number
}

export function isRemovableTransaction(transaction: { referenceType?: string }): boolean {
  return (REMOVABLE_REFERENCE_TYPES as readonly string[]).includes(transaction.referenceType ?? "")
}

export function roundToCents(value: number): number {
  const rounded = Math.round((value + Number.EPSILON) * 100) / 100
  return rounded === 0 ? 0 : rounded
}

// Net effect the given transactions currently have on the account balance.
// Execution adds a debit's full amount (src/lib/ledger.ts), and settling it
// subtracts each payment from the balance while accumulating it in amountPaid
// without creating a credit entry (the transaction PUT route). So a debit
// contributes amount - amountPaid; a credit subtracts its amount.
export function removedBalanceContribution(transactions: BalanceTransaction[]): number {
  const total = transactions.reduce(
    (sum, t) => (t.type === "debit" ? sum + t.amount - (t.amountPaid ?? 0) : sum - t.amount),
    0
  )
  return roundToCents(total)
}
