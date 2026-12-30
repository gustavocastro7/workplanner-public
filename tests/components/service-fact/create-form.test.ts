import { describe, it, expect } from "vitest"

import { collectCreateErrors, validateCreateForm } from "@/components/service-fact/create-form"

const valid = {
  clientId: "c1",
  date: "2026-11-25",
  startTime: "09:00",
  endTime: "10:00",
  locationId: "l1",
  locationRequired: true,
  locationNote: "",
}

describe("validateCreateForm", () => {
  it("accepts a complete form", () => {
    expect(validateCreateForm(valid)).toBeNull()
  })

  it("accepts a location note in place of a location", () => {
    expect(validateCreateForm({ ...valid, locationId: "", locationNote: "Portão lateral" })).toBeNull()
  })

  it("requires a location or a note when a service needs one", () => {
    expect(validateCreateForm({ ...valid, locationId: "", locationNote: "" })).toBe(
      "Selecione o local ou informe uma observação de local."
    )
  })

  it("requires the client", () => {
    expect(validateCreateForm({ ...valid, clientId: "" })).toBe("Selecione o cliente.")
  })

  it("requires a location when a service needs one", () => {
    expect(validateCreateForm({ ...valid, locationId: "" })).toBe(
      "Selecione o local ou informe uma observação de local."
    )
  })

  it("accepts no location when no chosen service needs one", () => {
    expect(validateCreateForm({ ...valid, locationId: "", locationRequired: false })).toBeNull()
  })

  it("reports each field error by key, in form order", () => {
    expect(collectCreateErrors({ ...valid, clientId: "", locationId: "", date: "", endTime: "" })).toEqual({
      clientId: "Selecione o cliente.",
      locationId: "Selecione o local ou informe uma observação de local.",
      date: "Informe a data.",
      endTime: "Informe o horário de fim.",
    })
  })

  it("requires date and times", () => {
    expect(validateCreateForm({ ...valid, date: "" })).toBe("Informe a data.")
    expect(validateCreateForm({ ...valid, startTime: "" })).toBe("Informe o horário de início.")
  })
})
