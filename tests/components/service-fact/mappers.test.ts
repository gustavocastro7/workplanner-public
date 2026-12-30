import { describe, it, expect } from "vitest"
import { computeDraftTotals, draftsToPayload, extraServiceOptions, factToDrafts, validateDrafts } from "@/components/service-fact/mappers"
import type { FactDrafts } from "@/components/service-fact/mappers"
import type { ServiceFact } from "@/components/service-fact/types"

const drafts: FactDrafts = {
  items: [
    { key: "i1", serviceId: "s1", quantity: 2, unitPrice: 50, discount: 10, providerPayment: 40 },
    { key: "i2", serviceId: "s2", quantity: 1, unitPrice: 30, discount: 0, providerPayment: 10 },
  ],
  expenses: [{ key: "draft-e1", description: " Material ", amount: 5, category: "", serviceItemId: "i1" }],
  credits: [{ key: "c1", description: "Cortesia", amount: 20 }],
}

describe("service fact mappers", () => {
  it("builds the API payload keeping item keys as ids", () => {
    const payload = draftsToPayload(drafts)
    expect(payload.items.map((i) => i._id)).toEqual(["i1", "i2"])
    expect(payload.expenses).toEqual([{ description: "Material", amount: 5, serviceItemId: "i1" }])
  })

  it("drops expense links to removed items", () => {
    const payload = draftsToPayload({ ...drafts, items: [drafts.items[1]!] })
    expect(payload.expenses[0]).not.toHaveProperty("serviceItemId")
  })

  it("computes totals from the drafts", () => {
    const totals = computeDraftTotals(drafts)
    expect(totals.subtotal).toBe(120)
    expect(totals.totalToCharge).toBe(100)
    expect(totals.totalProviderPayment).toBe(50)
    expect(totals.profit).toBe(45)
  })

  it("validates drafts", () => {
    expect(validateDrafts(drafts)).toBeNull()
    expect(validateDrafts({ ...drafts, items: [] })).toMatch(/at least one item/)
    expect(validateDrafts({ ...drafts, items: [{ ...drafts.items[0]!, serviceId: "" }] })).toMatch(/serviço/i)
    expect(validateDrafts({ ...drafts, credits: [{ key: "c", description: "x", amount: 999 }] })).toMatch(/credits/)
  })

  it("maps a fact into drafts", () => {
    const fact = {
      items: [{ _id: "a", serviceId: "s1", serviceSnapshot: { name: "L" }, quantity: 1, unitPrice: 10, providerPayment: 2, total: 10 }],
      expenses: [{ _id: "x", description: "d", amount: 1, serviceItemId: "a" }],
      credits: [{ _id: "y", description: "c", amount: 1 }],
    } as unknown as ServiceFact
    const result = factToDrafts(fact)
    expect(result.items[0]).toMatchObject({ key: "a", serviceId: "s1", discount: 0 })
    expect(result.expenses[0]).toMatchObject({ key: "x", category: "", serviceItemId: "a" })
    expect(result.credits[0]).toMatchObject({ key: "y" })
  })
})

describe("service fact mappers - stored ids and removed services", () => {
  const stored: FactDrafts = {
    items: [{ key: "507f1f77bcf86cd799439011", serviceId: "s1", quantity: 1, unitPrice: 10, discount: 0, providerPayment: 0 }],
    expenses: [
      { key: "507f1f77bcf86cd799439012", description: "Old", amount: 1, category: "", serviceItemId: "" },
      { key: "draft-abc-1", description: "New", amount: 1, category: "", serviceItemId: "" },
    ],
    credits: [
      { key: "507f1f77bcf86cd799439013", description: "Old", amount: 1 },
      { key: "draft-abc-2", description: "New", amount: 1 },
    ],
  }

  it("keeps _id for stored expenses and credits and omits it for new ones", () => {
    const payload = draftsToPayload(stored)
    expect(payload.expenses[0]).toMatchObject({ _id: "507f1f77bcf86cd799439012" })
    expect(payload.expenses[1]).not.toHaveProperty("_id")
    expect(payload.credits[0]).toMatchObject({ _id: "507f1f77bcf86cd799439013" })
    expect(payload.credits[1]).not.toHaveProperty("_id")
  })

  it("round-trips a stored fact keeping the stored serviceId of a removed service", () => {
    const fact = {
      items: [{ _id: "a", serviceId: "gone", serviceSnapshot: { name: "Antigo" }, quantity: 1, unitPrice: 10, providerPayment: 2, total: 10 }],
      expenses: [],
      credits: [],
    } as unknown as ServiceFact
    const loaded = factToDrafts(fact)
    expect(loaded.items[0]!.serviceId).toBe("gone")
    expect(validateDrafts(loaded)).toBeNull()
    expect(draftsToPayload(loaded).items[0]).toMatchObject({ _id: "a", serviceId: "gone" })
  })

  it("offers an extra read-only option labelled with the snapshot name for unknown services", () => {
    const fact = {
      items: [{ _id: "a", serviceId: "gone", serviceSnapshot: { name: "Antigo" }, quantity: 1, unitPrice: 10, providerPayment: 2, total: 10 }],
    } as unknown as ServiceFact
    const extra = extraServiceOptions(fact, new Set(["s1"]))
    expect(extra).toEqual([{ id: "gone", name: "Antigo (serviço removido ou inativo)", defaultPrice: 10 }])
    expect(extraServiceOptions(fact, new Set(["gone"]))).toEqual([])
  })
})
