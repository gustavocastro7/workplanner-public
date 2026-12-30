import { describe, it, expect } from "vitest"
import mongoose from "mongoose"
import ServiceFact from "@/models/ServiceFact"

const tenantId = new mongoose.Types.ObjectId()
const clientId = new mongoose.Types.ObjectId()

function baseFact(overrides: Record<string, unknown> = {}) {
  return {
    tenantId,
    clientSnapshot: { _id: clientId, name: "Ana" },
    date: new Date("2026-11-02"),
    startTime: "09:00",
    endTime: "10:00",
    status: "scheduled",
    paymentStatus: "not_executed",
    items: [
      {
        serviceSnapshot: { name: "Limpeza", category: "cleaning" },
        quantity: 1,
        unitPrice: 100,
        total: 100,
        providerPayment: 40,
      },
    ],
    expenses: [],
    credits: [],
    subtotal: 100,
    discountTotal: 0,
    expensesTotal: 0,
    creditsTotal: 0,
    totalToCharge: 100,
    totalProviderPayment: 40,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  }
}

describe("ServiceFact model", () => {
  it("accepts a valid fact with one item", () => {
    const doc = new ServiceFact(baseFact())
    expect(doc.validateSync()).toBeUndefined()
  })

  it("rejects an unknown execution status", () => {
    const doc = new ServiceFact(baseFact({ status: "draft" }))
    expect(doc.validateSync()?.errors.status).toBeDefined()
  })

  it("rejects an unknown payment status", () => {
    const doc = new ServiceFact(baseFact({ paymentStatus: "refunded" }))
    expect(doc.validateSync()?.errors.paymentStatus).toBeDefined()
  })

  it("requires tenantId", () => {
    const rest: Record<string, unknown> = { ...baseFact() }
    delete rest.tenantId
    const doc = new ServiceFact(rest)
    expect(doc.validateSync()?.errors.tenantId).toBeDefined()
  })

  it("keeps expense serviceItemId when provided", () => {
    const itemId = new mongoose.Types.ObjectId()
    const doc = new ServiceFact(
      baseFact({
        expenses: [{ description: "Produto", amount: 12, serviceItemId: itemId, createdAt: new Date() }],
      })
    )
    expect(String(doc.expenses[0]!.serviceItemId)).toBe(String(itemId))
  })
})
