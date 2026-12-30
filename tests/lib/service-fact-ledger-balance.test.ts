import { describe, it, expect } from "vitest"
import {
  isRemovableTransaction,
  removedBalanceContribution,
  roundToCents,
} from "@/lib/service-fact/ledger-balance"

describe("removedBalanceContribution", () => {
  it("counts an open debit at its full amount", () => {
    expect(removedBalanceContribution([{ type: "debit", amount: 100, amountPaid: 0 }])).toBe(100)
  })

  it("counts a fully paid debit as zero", () => {
    expect(removedBalanceContribution([{ type: "debit", amount: 100, amountPaid: 100 }])).toBe(0)
  })

  it("counts only the unpaid remainder of a partially paid debit", () => {
    expect(removedBalanceContribution([{ type: "debit", amount: 100, amountPaid: 40 }])).toBe(60)
  })

  it("treats a missing amountPaid as zero", () => {
    expect(removedBalanceContribution([{ type: "debit", amount: 80 }])).toBe(80)
  })

  it("subtracts credit entries", () => {
    expect(
      removedBalanceContribution([
        { type: "debit", amount: 100, amountPaid: 0 },
        { type: "credit", amount: 30 },
      ])
    ).toBe(70)
  })

  it("returns zero for no transactions", () => {
    expect(removedBalanceContribution([])).toBe(0)
  })

  it("rounds to cents", () => {
    expect(
      removedBalanceContribution([
        { type: "debit", amount: 0.1, amountPaid: 0 },
        { type: "debit", amount: 0.2, amountPaid: 0 },
      ])
    ).toBe(0.3)
    expect(removedBalanceContribution([{ type: "debit", amount: 100.1, amountPaid: 33.3 }])).toBe(66.8)
  })

  it("sums several debits with mixed payment states", () => {
    expect(
      removedBalanceContribution([
        { type: "debit", amount: 50, amountPaid: 50 },
        { type: "debit", amount: 25.5, amountPaid: 10.25 },
        { type: "debit", amount: 10, amountPaid: 0 },
      ])
    ).toBe(25.25)
  })
})

describe("isRemovableTransaction", () => {
  it("selects only appointment and service_fact references", () => {
    expect(isRemovableTransaction({ referenceType: "appointment" })).toBe(true)
    expect(isRemovableTransaction({ referenceType: "service_fact" })).toBe(true)
    expect(isRemovableTransaction({ referenceType: "adjustment" })).toBe(false)
    expect(isRemovableTransaction({ referenceType: "payment" })).toBe(false)
    expect(isRemovableTransaction({})).toBe(false)
  })

  it("keeps an unrelated adjustment out of the removed contribution", () => {
    const all = [
      { type: "debit" as const, amount: 100, amountPaid: 0, referenceType: "service_fact" },
      { type: "debit" as const, amount: 500, amountPaid: 0, referenceType: "adjustment" },
    ]
    expect(removedBalanceContribution(all.filter(isRemovableTransaction))).toBe(100)
  })
})

describe("roundToCents", () => {
  it("rounds to two decimals and normalizes negative zero", () => {
    expect(roundToCents(1.005)).toBe(1.01)
    expect(Object.is(roundToCents(-0), 0)).toBe(true)
    expect(Object.is(roundToCents(-0.001), 0)).toBe(true)
  })
})
