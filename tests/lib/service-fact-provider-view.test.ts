import { describe, it, expect } from "vitest"
import { toProviderFact } from "@/lib/service-fact/provider-view"

const FORBIDDEN = [
  "tenantId",
  "clientId",
  "totalToCharge",
  "profit",
  "subtotal",
  "discountTotal",
  "expensesTotal",
  "creditsTotal",
  "expenses",
  "credits",
  "unitPrice",
  "discount",
  "total",
  "providerPayment",
  "serviceId",
  "email",
  "phone",
]

function keysDeep(value: unknown, acc = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => keysDeep(v, acc))
  else if (value && typeof value === "object" && !(value instanceof Date)) {
    for (const [k, v] of Object.entries(value)) {
      acc.add(k)
      keysDeep(v, acc)
    }
  }
  return acc
}

const full = {
  _id: "f1",
  tenantId: "t1",
  clientId: "c1",
  date: new Date("2026-11-02"),
  startTime: "09:00",
  endTime: "10:00",
  status: "scheduled",
  paymentStatus: "not_executed",
  items: [
    {
      _id: "i1",
      serviceId: "s1",
      serviceSnapshot: { name: "Poda", category: "gardening", estimatedDuration: 60 },
      quantity: 2,
      unitPrice: 100,
      discount: 10,
      total: 190,
      providerPayment: 40,
    },
  ],
  expenses: [{ description: "x", amount: 5 }],
  credits: [{ description: "y", amount: 5 }],
  clientSnapshot: { _id: "c1", name: "Ana", email: "a@x.com", phone: "123" },
  locationId: { _id: "l1", coordinates: { lat: 1, lng: 2 } },
  locationSnapshot: { _id: "l1", name: "Casa", address: "Rua 1", city: "SP", state: "SP" },
  locationNote: "portao azul",
  notes: "n",
  executionNotes: "e",
  checkedInAt: new Date(),
  checkedInLocation: { lat: 1, lng: 2, accuracy: 3 },
  photos: [{ _id: "p1", url: "u", thumbUrl: "t", caption: "c", uploadedAt: new Date(), uploadedBy: "u1" }],
  signature: { data: "d", signedAt: new Date(), signedBy: "provider", clientName: "Ana" },
  subtotal: 190,
  discountTotal: 10,
  expensesTotal: 5,
  creditsTotal: 5,
  totalToCharge: 180,
  totalProviderPayment: 40,
  profit: 140,
}

describe("toProviderFact", () => {
  it("never exposes charge, margin, line prices, tenant or client identifiers", () => {
    const keys = keysDeep(toProviderFact(full))
    for (const forbidden of FORBIDDEN) expect(keys.has(forbidden)).toBe(false)
  })

  it("keeps what the provider screens render", () => {
    const view = toProviderFact(full) as Record<string, unknown>
    expect(view._id).toBe("f1")
    expect(view.totalProviderPayment).toBe(40)
    expect(view.items).toEqual([{ serviceSnapshot: { name: "Poda", category: "gardening" }, quantity: 2 }])
    expect(view.clientSnapshot).toEqual({ name: "Ana" })
    expect(view.locationId).toEqual({ coordinates: { lat: 1, lng: 2 } })
    expect(view.locationNote).toBe("portao azul")
    expect(view.checkedInLocation).toEqual({ lat: 1, lng: 2, accuracy: 3 })
    expect((view.photos as Array<Record<string, unknown>>)[0]).not.toHaveProperty("uploadedBy")
  })

  it("tolerates a fact with no location, client or items", () => {
    const view = toProviderFact({ _id: "f2", date: new Date(), startTime: "09:00", endTime: "10:00", status: "scheduled" })
    expect(view.items).toEqual([])
    expect(view).not.toHaveProperty("locationSnapshot")
  })
})
