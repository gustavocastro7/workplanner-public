import { describe, it, expect } from "vitest"
import { validateFactPayload, isValidTimeOfDay } from "@/lib/service-fact/validation"

const item = { serviceId: "s1", quantity: 1, unitPrice: 100, providerPayment: 40 }

describe("validateFactPayload", () => {
  it("rejects null elements in items, expenses and credits instead of throwing", () => {
    const nulls = null as never
    expect(validateFactPayload({ items: [nulls], expenses: [], credits: [] }).ok).toBe(false)
    expect(validateFactPayload({ items: [item], expenses: [nulls], credits: [] }).ok).toBe(false)
    expect(validateFactPayload({ items: [item], expenses: [], credits: [nulls] }).ok).toBe(false)
  })

  it("requires a non-empty description on expenses and credits", () => {
    expect(validateFactPayload({ items: [item], expenses: [{ description: "", amount: 1 }], credits: [] })).toEqual({
      ok: false,
      error: "each expense requires a description",
    })
    expect(
      validateFactPayload({ items: [item], expenses: [], credits: [{ description: undefined as never, amount: 1 }] })
    ).toEqual({ ok: false, error: "each credit requires a description" })
  })

  it("accepts a fact with at least one item", () => {
    expect(validateFactPayload({ items: [item], expenses: [], credits: [] })).toEqual({ ok: true })
  })

  // [RF-1]
  it("rejects a fact without items", () => {
    const result = validateFactPayload({ items: [], expenses: [], credits: [] })
    expect(result).toEqual({ ok: false, error: "at least one item is required" })
  })

  it("rejects an item with quantity below 1", () => {
    const result = validateFactPayload({ items: [{ ...item, quantity: 0 }], expenses: [], credits: [] })
    expect(result.ok).toBe(false)
  })

  it("rejects a negative unit price", () => {
    const result = validateFactPayload({ items: [{ ...item, unitPrice: -1 }], expenses: [], credits: [] })
    expect(result.ok).toBe(false)
  })

  // [RF-4]
  it("rejects an expense linked to an item that is not in the fact", () => {
    const result = validateFactPayload({
      items: [{ ...item, _id: "i1" }],
      expenses: [{ description: "Produto", amount: 5, serviceItemId: "i2" }],
      credits: [],
    })
    expect(result).toEqual({ ok: false, error: "expense serviceItemId must reference an item of this fact" })
  })

  it("accepts an expense linked to an existing item", () => {
    const result = validateFactPayload({
      items: [{ ...item, _id: "i1" }],
      expenses: [{ description: "Produto", amount: 5, serviceItemId: "i1" }],
      credits: [],
    })
    expect(result.ok).toBe(true)
  })

  it("rejects an item discount above quantity * unitPrice", () => {
    const result = validateFactPayload({
      items: [{ ...item, quantity: 2, unitPrice: 50, discount: 101 }],
      expenses: [],
      credits: [],
    })
    expect(result).toEqual({ ok: false, error: "item discount must not exceed quantity * unitPrice" })
  })

  it("accepts an item discount equal to quantity * unitPrice", () => {
    const result = validateFactPayload({
      items: [{ ...item, quantity: 2, unitPrice: 50, discount: 100 }],
      expenses: [],
      credits: [],
    })
    expect(result.ok).toBe(true)
  })

  it("rejects credits above the subtotal", () => {
    const result = validateFactPayload({
      items: [item],
      expenses: [],
      credits: [{ description: "a", amount: 60 }, { description: "b", amount: 50 }],
    })
    expect(result).toEqual({ ok: false, error: "credits must not exceed the subtotal" })
  })

  it("accepts credits equal to the subtotal", () => {
    const result = validateFactPayload({
      items: [item],
      expenses: [],
      credits: [{ description: "a", amount: 100 }],
    })
    expect(result.ok).toBe(true)
  })

  it("rejects a credit with a negative amount", () => {
    const result = validateFactPayload({ items: [item], expenses: [], credits: [{ description: "x", amount: -2 }] })
    expect(result.ok).toBe(false)
  })
})

describe("isValidTimeOfDay", () => {
  it("accepts zero padded HH:MM within a day", () => {
    for (const value of ["00:00", "09:30", "23:59"]) expect(isValidTimeOfDay(value)).toBe(true)
  })

  it("rejects malformed or out of range values", () => {
    for (const value of ["9:00", "abc", "24:00", "12:60", "12:5", "12:30:00", "", " 09:00"]) {
      expect(isValidTimeOfDay(value)).toBe(false)
    }
  })
})
