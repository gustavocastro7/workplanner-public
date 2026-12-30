import { describe, it, expect } from "vitest"

import { toOwnerFact } from "@/lib/service-fact/owner-view"

const fullFact = {
  _id: "f1",
  tenantId: "tenant-1",
  clientId: "c1",
  providerId: "p1",
  date: new Date("2026-10-30T00:00:00Z"),
  startTime: "09:00",
  endTime: "10:00",
  status: "scheduled",
  paymentStatus: "pending",
  items: [
    {
      serviceId: "s1",
      serviceSnapshot: { name: "Cleaning", category: "home" },
      quantity: 2,
      unitPrice: 50,
      discount: 5,
      total: 95,
      providerPayment: 40,
    },
  ],
  expenses: [{ description: "Fuel", amount: 10 }],
  credits: [{ description: "Promo", amount: 5 }],
  clientSnapshot: { name: "Bob", email: "bob@x.test" },
  locationSnapshot: { name: "HQ", address: "1 Main St", city: "Town", state: "SC", _id: "l1" },
  providerSnapshot: { name: "Ana" },
  subtotal: 100,
  discountTotal: 5,
  expensesTotal: 10,
  creditsTotal: 5,
  totalToCharge: 100,
  totalProviderPayment: 40,
  profit: 50,
  notes: "internal note",
}

describe("toOwnerFact", () => {
  it("exposes only the owner-facing fields", () => {
    const view = toOwnerFact(fullFact)
    expect(view).toEqual({
      _id: "f1",
      date: fullFact.date,
      startTime: "09:00",
      endTime: "10:00",
      status: "scheduled",
      items: [{ serviceSnapshot: { name: "Cleaning", category: "home" }, quantity: 2 }],
      locationSnapshot: { name: "HQ", address: "1 Main St", city: "Town", state: "SC" },
      totalToCharge: 100,
    })
  })

  it("never leaks internal or money fields", () => {
    const serialized = JSON.stringify(toOwnerFact(fullFact))
    for (const key of [
      "providerPayment",
      "totalProviderPayment",
      "profit",
      "expenses",
      "credits",
      "unitPrice",
      "discount",
      "subtotal",
      "tenantId",
      "providerId",
      "providerSnapshot",
      "clientId",
      "clientSnapshot",
      "notes",
    ]) {
      expect(serialized).not.toContain(`"${key}"`)
    }
  })

  it("falls back to locationNote and does not crash when both location fields are missing", () => {
    const withoutLocation: Omit<typeof fullFact, "locationSnapshot" | "items"> & Partial<Pick<typeof fullFact, "items">> = {
      ...fullFact,
    }
    delete (withoutLocation as Partial<typeof fullFact>).locationSnapshot
    delete withoutLocation.items
    expect(toOwnerFact({ ...withoutLocation, locationNote: "Back gate" }).locationNote).toBe("Back gate")
    const bare = toOwnerFact(withoutLocation)
    expect(bare.items).toEqual([])
    expect(bare).not.toHaveProperty("locationSnapshot")
    expect(bare).not.toHaveProperty("locationNote")
  })
})
