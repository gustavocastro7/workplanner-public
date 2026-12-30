import { describe, it, expect } from "vitest"
import {
  FALLBACK_TIMEZONE,
  addDays,
  addMonths,
  addYears,
  dayEnd,
  dayStart,
  formatCalendarDay,
  startOfTenantToday,
  tenantTimezone,
  toCalendarDay,
  todayInTimezone,
} from "@/lib/timezone"

describe("todayInTimezone", () => {
  it("resolves the calendar day in the tenant's zone, not the server's", () => {
    // 2026-08-16T00:30Z is still 2026-08-15 (21:30) in Sao Paulo.
    const now = new Date("2026-08-16T00:30:00.000Z")
    expect(todayInTimezone("America/Sao_Paulo", now)).toBe("2026-08-15")
    expect(todayInTimezone("UTC", now)).toBe("2026-08-16")
  })

  it("resolves a zone ahead of UTC onto the next day", () => {
    // 2026-08-15T22:00Z is already 2026-08-16 (07:00) in Tokyo.
    const now = new Date("2026-08-15T22:00:00.000Z")
    expect(todayInTimezone("Asia/Tokyo", now)).toBe("2026-08-16")
    expect(todayInTimezone("UTC", now)).toBe("2026-08-15")
  })

  it("falls back to the default zone when given an unknown one", () => {
    const now = new Date("2026-08-16T00:30:00.000Z")
    expect(todayInTimezone("Not/AZone", now)).toBe(todayInTimezone(FALLBACK_TIMEZONE, now))
  })
})

describe("tenantTimezone", () => {
  it("reads the configured zone", () => {
    expect(tenantTimezone({ settings: { defaultTimezone: "Asia/Tokyo" } })).toBe("Asia/Tokyo")
  })

  it("falls back when the tenant has no settings, no zone, or an invalid zone", () => {
    expect(tenantTimezone(null)).toBe(FALLBACK_TIMEZONE)
    expect(tenantTimezone({})).toBe(FALLBACK_TIMEZONE)
    expect(tenantTimezone({ settings: {} })).toBe(FALLBACK_TIMEZONE)
    expect(tenantTimezone({ settings: { defaultTimezone: "Not/AZone" } })).toBe(FALLBACK_TIMEZONE)
  })
})

describe("toCalendarDay", () => {
  it("reports the local calendar day, not the UTC one", () => {
    // Built from local parts, so this is the local day by construction.
    const d = new Date(2026, 7, 15, 21, 30) // 2026-08-15 21:30 local
    expect(toCalendarDay(d)).toBe("2026-08-15")
  })

  it("zero-pads month and day", () => {
    expect(toCalendarDay(new Date(2026, 0, 5))).toBe("2026-01-05")
  })

  it("agrees with dayStart, so a round-trip keeps the same day", () => {
    const d = new Date(2026, 7, 15, 21, 30)
    expect(dayStart(toCalendarDay(d)).toISOString()).toBe("2026-08-15T00:00:00.000Z")
  })
})

describe("formatCalendarDay", () => {
  // Found in the browser: the agenda showed 15/08 for an appointment stored on
  // 2026-08-16. Default formatting reads UTC midnight in local time, which is
  // the previous day for anyone west of UTC.
  it("renders the stored day, not the day it becomes in local time", () => {
    expect(formatCalendarDay("2026-08-16T00:00:00.000Z")).toBe("16/08/2026")
    expect(formatCalendarDay(new Date("2026-08-16T00:00:00.000Z"))).toBe("16/08/2026")
  })

  it("does not drift across a month boundary", () => {
    expect(formatCalendarDay("2026-09-01T00:00:00.000Z")).toBe("01/09/2026")
  })

  it("does not drift across a year boundary", () => {
    expect(formatCalendarDay("2027-01-01T00:00:00.000Z")).toBe("01/01/2027")
  })

  it("round-trips whatever dayStart produced", () => {
    expect(formatCalendarDay(dayStart("2026-08-16"))).toBe("16/08/2026")
  })

  it("honours a different locale", () => {
    expect(formatCalendarDay("2026-08-16T00:00:00.000Z", "en-CA")).toBe("2026-08-16")
  })
})

describe("day anchors", () => {
  it("anchors a day to UTC midnight, matching how appointment dates are stored", () => {
    expect(dayStart("2026-08-15").toISOString()).toBe("2026-08-15T00:00:00.000Z")
    expect(dayStart("2026-08-15").getTime()).toBe(new Date("2026-08-15").getTime())
  })

  it("ends the day just before the next UTC midnight", () => {
    expect(dayEnd("2026-08-15").toISOString()).toBe("2026-08-15T23:59:59.999Z")
  })
})

describe("arithmetic stays on the UTC anchor", () => {
  it("adds days without drifting off midnight", () => {
    expect(addDays(dayStart("2026-08-15"), 7).toISOString()).toBe("2026-08-22T00:00:00.000Z")
  })

  it("adds days across a month boundary", () => {
    expect(addDays(dayStart("2026-08-30"), 3).toISOString()).toBe("2026-09-02T00:00:00.000Z")
  })

  it("adds months and years", () => {
    expect(addMonths(dayStart("2026-08-15"), 1).toISOString()).toBe("2026-09-15T00:00:00.000Z")
    expect(addYears(dayStart("2026-08-15"), 5).toISOString()).toBe("2031-08-15T00:00:00.000Z")
  })

  it("is unaffected by the server's local offset", () => {
    // setUTCDate is used rather than setDate precisely so a non-UTC server
    // cannot shift the anchor.
    const anchor = dayStart("2026-08-15")
    expect(addDays(anchor, 1).getUTCHours()).toBe(0)
    expect(addMonths(anchor, 1).getUTCHours()).toBe(0)
  })
})

describe("startOfTenantToday", () => {
  it("anchors the tenant's current day for range queries", () => {
    const now = new Date("2026-08-16T00:30:00.000Z")
    expect(startOfTenantToday("America/Sao_Paulo", now).toISOString()).toBe("2026-08-15T00:00:00.000Z")
    expect(startOfTenantToday("UTC", now).toISOString()).toBe("2026-08-16T00:00:00.000Z")
  })
})
