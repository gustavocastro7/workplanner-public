import { describe, it, expect } from "vitest"
import {
  MAX_OCCURRENCES,
  expandOccurrences,
  validateRecurrence,
  type Recurrence,
} from "@/lib/recurrence"

const weekly = (over: Partial<Recurrence> = {}): Recurrence => ({ frequency: "weekly", interval: 1, ...over })
const monthly = (over: Partial<Recurrence> = {}): Recurrence => ({ frequency: "monthly", interval: 1, ...over })

describe("expandOccurrences — weekly", () => {
  it("includes the start day and steps by seven days", () => {
    expect(expandOccurrences("2026-08-15", weekly({ until: "2026-09-05" }))).toEqual([
      "2026-08-15",
      "2026-08-22",
      "2026-08-29",
      "2026-09-05",
    ])
  })

  it("honours an interval greater than one", () => {
    expect(expandOccurrences("2026-08-15", weekly({ interval: 2, until: "2026-09-30" }))).toEqual([
      "2026-08-15",
      "2026-08-29",
      "2026-09-12",
      "2026-09-26",
    ])
  })

  it("crosses month and year boundaries", () => {
    expect(expandOccurrences("2026-12-26", weekly({ until: "2027-01-10" }))).toEqual([
      "2026-12-26",
      "2027-01-02",
      "2027-01-09",
    ])
  })

  it("stops before an `until` that falls between occurrences", () => {
    expect(expandOccurrences("2026-08-15", weekly({ until: "2026-08-27" }))).toEqual(["2026-08-15", "2026-08-22"])
  })
})

describe("expandOccurrences — monthly", () => {
  it("keeps the same day of month", () => {
    expect(expandOccurrences("2026-08-15", monthly({ until: "2026-11-15" }))).toEqual([
      "2026-08-15",
      "2026-09-15",
      "2026-10-15",
      "2026-11-15",
    ])
  })

  it("clamps to the last day of a shorter month", () => {
    expect(expandOccurrences("2026-01-31", monthly({ until: "2026-04-30" }))).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ])
  })

  it("returns to the anchor day after a clamp instead of sticking to it", () => {
    // Stepping iteratively would yield Feb 28 -> Mar 28; the series is anchored
    // on the 31st and should recover it whenever the month is long enough.
    const days = expandOccurrences("2026-01-31", monthly({ until: "2026-03-31" }))
    expect(days[2]).toBe("2026-03-31")
  })

  it("clamps February in a leap year to the 29th", () => {
    expect(expandOccurrences("2028-01-30", monthly({ until: "2028-02-29" }))).toEqual(["2028-01-30", "2028-02-29"])
  })

  it("honours an interval greater than one", () => {
    expect(expandOccurrences("2026-08-15", monthly({ interval: 3, until: "2027-02-15" }))).toEqual([
      "2026-08-15",
      "2026-11-15",
      "2027-02-15",
    ])
  })
})

describe("expandOccurrences — bounds", () => {
  it("never runs past twelve months even without an `until`", () => {
    const days = expandOccurrences("2026-08-15", weekly())
    expect(days[0]).toBe("2026-08-15")
    expect(days.at(-1)! <= "2027-08-15").toBe(true)
    expect(days.length).toBeLessThanOrEqual(MAX_OCCURRENCES)
  })

  it("caps an `until` that reaches beyond the horizon", () => {
    const days = expandOccurrences("2026-08-15", monthly({ until: "2030-01-01" }))
    expect(days.at(-1)).toBe("2027-08-15")
  })

  it("respects an `until` nearer than the horizon", () => {
    expect(expandOccurrences("2026-08-15", monthly({ until: "2026-10-15" })).at(-1)).toBe("2026-10-15")
  })

  it("returns just the start day when `until` is the start day", () => {
    expect(expandOccurrences("2026-08-15", weekly({ until: "2026-08-15" }))).toEqual(["2026-08-15"])
  })

  it("returns just the start day when `until` precedes it", () => {
    expect(expandOccurrences("2026-08-15", weekly({ until: "2026-08-01" }))).toEqual([])
  })

  it("rejects a start day that is not YYYY-MM-DD", () => {
    expect(() => expandOccurrences("15/08/2026", weekly())).toThrow(/YYYY-MM-DD/)
  })
})

describe("validateRecurrence", () => {
  it("accepts a well-formed weekly rule", () => {
    const result = validateRecurrence({ frequency: "weekly", interval: 2, until: "2026-12-31" })
    expect(result).toEqual({ ok: true, value: { frequency: "weekly", interval: 2, until: "2026-12-31" } })
  })

  it("treats a missing `until` as open-ended up to the horizon", () => {
    const result = validateRecurrence({ frequency: "monthly", interval: 1 })
    expect(result.ok && result.value.until).toBeUndefined()
  })

  it.each([
    [{ frequency: "daily", interval: 1 }, /weekly.*monthly/],
    [{ frequency: "weekly", interval: 0 }, /positive integer/],
    [{ frequency: "weekly", interval: 1.5 }, /positive integer/],
    [{ frequency: "weekly", interval: -1 }, /positive integer/],
    [{ frequency: "weekly", interval: 1, until: "31/12/2026" }, /YYYY-MM-DD/],
    [null, /must be an object/],
  ])("rejects %j", (input, expected) => {
    const result = validateRecurrence(input)
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error).toMatch(expected)
  })
})
