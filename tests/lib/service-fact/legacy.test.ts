import { describe, it, expect } from "vitest"
import { toLegacyAppointment, type LegacyFactInput } from "@/lib/service-fact/legacy"

const base: LegacyFactInput = {
  _id: "fact-1",
  clientId: { _id: "client-1", name: "Acme" },
  locationId: { _id: "loc-1", name: "HQ" },
  providerId: { _id: "prov-1", name: "Ana" },
  items: [{ serviceId: "svc-1", serviceSnapshot: { name: "Cleaning" } }],
  date: new Date("2026-03-10T12:00:00Z"),
  startTime: "09:00",
  endTime: "11:00",
  totalToCharge: 200,
  totalProviderPayment: 120,
  status: "scheduled",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
}

describe("toLegacyAppointment", () => {
  it("maps a fact to the legacy appointment shape", () => {
    expect(toLegacyAppointment(base)).toEqual({
      _id: "fact-1",
      clientId: "client-1",
      clientName: "Acme",
      locationId: "loc-1",
      locationName: "HQ",
      locationNote: undefined,
      serviceId: "svc-1",
      serviceName: "Cleaning",
      providerId: "prov-1",
      providerName: "Ana",
      date: "2026-03-10",
      startTime: "09:00",
      endTime: "11:00",
      clientCharge: 200,
      providerPayment: 120,
      profit: 80,
      status: "scheduled",
      notes: undefined,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-02T00:00:00.000Z",
    })
  })

  it("uses the first item for serviceId and serviceName when there are several", () => {
    const result = toLegacyAppointment({
      ...base,
      items: [
        { serviceId: "svc-1", serviceSnapshot: { name: "Cleaning" } },
        { serviceId: "svc-2", serviceSnapshot: { name: "Gardening" } },
      ],
      totalToCharge: 500,
      totalProviderPayment: 300,
    })
    expect(result.serviceId).toBe("svc-1")
    expect(result.serviceName).toBe("Cleaning")
    expect(result.clientCharge).toBe(500)
    expect(result.providerPayment).toBe(300)
  })

  it("handles a fact with no items", () => {
    const result = toLegacyAppointment({ ...base, items: [] })
    expect(result.serviceId).toBeUndefined()
    expect(result.serviceName).toBeUndefined()
  })

  it("handles a fact without location or provider", () => {
    const { locationId, providerId, ...rest } = base
    const result = toLegacyAppointment({ ...rest, locationNote: "Ask Ana" })
    expect(result.locationId).toBeUndefined()
    expect(result.locationName).toBeUndefined()
    expect(result.locationNote).toBe("Ask Ana")
    expect(result.providerId).toBeNull()
    expect(result.providerName).toBeNull()
  })

  it("keeps the legacy profit formula, clamped at zero", () => {
    expect(toLegacyAppointment({ ...base, totalToCharge: 50, totalProviderPayment: 120 }).profit).toBe(0)
  })

  it("falls back to snapshots when references are not populated", () => {
    const result = toLegacyAppointment({
      ...base,
      clientId: "client-1",
      clientSnapshot: { name: "Acme Snap" },
      providerId: "prov-1",
      providerSnapshot: { name: "Ana Snap" },
    })
    expect(result.clientId).toBe("client-1")
    expect(result.clientName).toBe("Acme Snap")
    expect(result.providerName).toBe("Ana Snap")
  })

  it("never exposes new fact fields", () => {
    const result = toLegacyAppointment({
      ...base,
      ...({ items: base.items, expenses: [], credits: [], paymentStatus: "open" } as object),
    })
    for (const key of ["items", "expenses", "credits", "paymentStatus", "clientSnapshot"]) {
      expect(result).not.toHaveProperty(key)
    }
  })
})
