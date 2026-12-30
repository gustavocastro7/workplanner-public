import { describe, it, expect } from "vitest"
import { computeItemTotal, computeFactTotals } from "@/lib/service-fact/totals"

describe("computeItemTotal", () => {
  it("applies quantity, unit price and item discount", () => {
    expect(computeItemTotal({ quantity: 2, unitPrice: 50, discount: 10 })).toBe(90)
  })

  it("defaults discount to zero", () => {
    expect(computeItemTotal({ quantity: 1, unitPrice: 80 })).toBe(80)
  })

  // [RF-5]
  it("rounds to cents", () => {
    expect(computeItemTotal({ quantity: 1, unitPrice: 0.1 + 0.2 })).toBe(0.3)
  })
})

describe("computeFactTotals", () => {
  const items = [
    { quantity: 1, unitPrice: 100, discount: 10, providerPayment: 40 },
    { quantity: 2, unitPrice: 25, providerPayment: 15 },
  ]

  it("sums net item totals into subtotal and reports discounts separately", () => {
    const totals = computeFactTotals({ items, expenses: [], credits: [] })
    expect(totals.subtotal).toBe(140) // (100-10) + (50)
    expect(totals.discountTotal).toBe(10)
    expect(totals.totalToCharge).toBe(140)
  })

  it("subtracts credits from totalToCharge only", () => {
    const totals = computeFactTotals({
      items,
      expenses: [],
      credits: [{ amount: 30 }],
    })
    expect(totals.creditsTotal).toBe(30)
    expect(totals.totalToCharge).toBe(110)
  })

  it("never lets expenses reduce totalProviderPayment", () => {
    const totals = computeFactTotals({
      items,
      expenses: [{ amount: 200 }],
      credits: [],
    })
    expect(totals.totalProviderPayment).toBe(55)
    expect(totals.expensesTotal).toBe(200)
  })

  it("computes profit as charge minus expenses minus provider payment", () => {
    const totals = computeFactTotals({
      items,
      expenses: [{ amount: 20 }],
      credits: [{ amount: 10 }],
    })
    // charge 130, expenses 20, provider 55
    expect(totals.profit).toBe(55)
  })

  it("returns zeroed totals for an empty fact", () => {
    const totals = computeFactTotals({ items: [], expenses: [], credits: [] })
    expect(totals).toEqual({
      subtotal: 0,
      discountTotal: 0,
      expensesTotal: 0,
      creditsTotal: 0,
      totalToCharge: 0,
      totalProviderPayment: 0,
      profit: 0,
    })
  })
})
