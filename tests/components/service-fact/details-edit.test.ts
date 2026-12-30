import { describe, it, expect } from "vitest"

import {
  detailsDraftToPayload,
  factToDetailsDraft,
  locationsForClient,
  validateDetailsDraft,
  type DetailsDraft,
} from "@/components/service-fact/details-edit"
import type { ServiceFact } from "@/components/service-fact/types"

const base: DetailsDraft = {
  date: "2026-11-20",
  startTime: "09:00",
  endTime: "10:00",
  providerId: "p1",
  locationId: "l1",
  locationNote: "portão azul",
  notes: "trazer escada",
}

function fact(overrides: Partial<ServiceFact> = {}): ServiceFact {
  return {
    _id: "f1",
    date: "2026-11-20T00:00:00.000Z",
    startTime: "09:00",
    endTime: "10:00",
    status: "scheduled",
    paymentStatus: "not_executed",
    providerId: { _id: "p1", name: "Ana" },
    locationId: { _id: "l1", name: "Casa" },
    locationNote: "portão azul",
    notes: "trazer escada",
    items: [],
    expenses: [],
    credits: [],
    subtotal: 0,
    discountTotal: 0,
    expensesTotal: 0,
    creditsTotal: 0,
    totalToCharge: 0,
    totalProviderPayment: 0,
    profit: 0,
    ...overrides,
  } as ServiceFact
}

describe("factToDetailsDraft", () => {
  it("maps a fact to the draft using the UTC calendar day", () => {
    expect(factToDetailsDraft(fact())).toEqual(base)
  })

  it("uses empty strings for missing optional fields", () => {
    const draft = factToDetailsDraft(
      fact({ providerId: undefined, locationId: undefined, locationNote: undefined, notes: undefined })
    )
    expect(draft).toMatchObject({ providerId: "", locationId: "", locationNote: "", notes: "" })
  })
})

describe("validateDetailsDraft", () => {
  it("accepts a valid draft", () => {
    expect(validateDetailsDraft(base)).toBeNull()
  })

  it("rejects an end time that is not after the start time", () => {
    expect(validateDetailsDraft({ ...base, endTime: "09:00" })).toMatch(/horário final/i)
    expect(validateDetailsDraft({ ...base, endTime: "08:00" })).toMatch(/horário final/i)
  })

  it("accepts a location note in place of a location when one is required", () => {
    expect(validateDetailsDraft({ ...base, locationId: "", locationNote: "portão azul" }, { locationRequired: true })).toBeNull()
  })

  it("requires a location or a note when one is required", () => {
    expect(validateDetailsDraft({ ...base, locationId: "", locationNote: "" }, { locationRequired: true })).toMatch(
      /localização ou uma observação/i
    )
  })

  it("rejects an empty date or time", () => {
    expect(validateDetailsDraft({ ...base, date: "" })).toMatch(/data/i)
    expect(validateDetailsDraft({ ...base, startTime: "" })).toMatch(/horário/i)
  })
})

describe("detailsDraftToPayload", () => {
  it("sends only the changed fields", () => {
    const payload = detailsDraftToPayload({ ...base, startTime: "10:00", endTime: "11:00" }, base, {
      providerLocked: false,
    })
    expect(payload).toEqual({ startTime: "10:00", endTime: "11:00" })
  })

  it("sends null when an optional field is cleared", () => {
    const payload = detailsDraftToPayload({ ...base, locationId: "", locationNote: "", notes: "" }, base, {
      providerLocked: false,
    })
    expect(payload).toEqual({ locationId: null, locationNote: null, notes: null })
  })

  it("never sends the provider when it is locked", () => {
    const payload = detailsDraftToPayload({ ...base, providerId: "p2" }, base, { providerLocked: true })
    expect(payload).not.toHaveProperty("providerId")
  })

  it("sends the provider when unlocked and changed, and null when cleared", () => {
    expect(detailsDraftToPayload({ ...base, providerId: "p2" }, base, { providerLocked: false })).toEqual({
      providerId: "p2",
    })
    expect(detailsDraftToPayload({ ...base, providerId: "" }, base, { providerLocked: false })).toEqual({
      providerId: null,
    })
  })

  it("returns an empty object when nothing changed", () => {
    expect(detailsDraftToPayload(base, base, { providerLocked: false })).toEqual({})
  })
})

describe("validateDetailsDraft with locationRequired", () => {
  it("rejects clearing the location when a service requires one", () => {
    expect(validateDetailsDraft({ ...base, locationId: "", locationNote: "" }, { locationRequired: true })).toMatch(/localiza/i)
  })

  it("allows clearing the location when no service requires one", () => {
    expect(validateDetailsDraft({ ...base, locationId: "" }, { locationRequired: false })).toBeNull()
    expect(validateDetailsDraft({ ...base, locationId: "" })).toBeNull()
  })

  it("accepts a chosen location when one is required", () => {
    expect(validateDetailsDraft(base, { locationRequired: true })).toBeNull()
  })
})

describe("locationsForClient", () => {
  const locations = [
    { _id: "l1", name: "Casa", clientId: { _id: "c1", name: "A" } },
    { _id: "l2", name: "Casa", clientId: { _id: "c2", name: "B" } },
    { _id: "l3", name: "Sede", clientId: "c1" },
  ]

  it("keeps only the locations of the appointment's client", () => {
    expect(locationsForClient(locations, "c1", "").map((l) => l._id)).toEqual(["l1", "l3"])
  })

  it("keeps the currently selected location even when it belongs to another client", () => {
    expect(locationsForClient(locations, "c1", "l2").map((l) => l._id)).toEqual(["l1", "l2", "l3"])
  })

  it("returns every location when the client is unknown", () => {
    expect(locationsForClient(locations, undefined, "")).toHaveLength(3)
  })
})
