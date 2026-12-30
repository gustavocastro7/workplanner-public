// D-010: a tenant operates in exactly one timezone. Which calendar day "today"
// is must be resolved against that timezone, not the server's — a Vercel
// function runs in UTC, so at 21:00 in America/Sao_Paulo the server is already
// on the next calendar day and a naive `new Date()` shows the wrong agenda.
//
// Storage convention: ServiceFact.date holds UTC midnight of the calendar day
// (`new Date("YYYY-MM-DD")`), carrying no time-of-day. Every helper here
// returns that same anchor so range queries line up with what is stored.

export const FALLBACK_TIMEZONE = "America/Sao_Paulo"

// Intl throws RangeError on an unknown zone. A tenant row with a stale or
// hand-edited timezone should degrade to the default rather than 500 the route.
function safeTimezone(timeZone: string | undefined | null): string {
  if (!timeZone) return FALLBACK_TIMEZONE
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone })
    return timeZone
  } catch {
    return FALLBACK_TIMEZONE
  }
}

export function tenantTimezone(tenant: { settings?: { defaultTimezone?: string } } | null | undefined): string {
  return safeTimezone(tenant?.settings?.defaultTimezone)
}

// The calendar day currently in progress in `timeZone`, as "YYYY-MM-DD".
// en-CA is the locale whose short date format is already ISO-ordered.
export function todayInTimezone(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: safeTimezone(timeZone),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

// The calendar day a Date falls on according to the *local* clock, as
// "YYYY-MM-DD". Client-side counterpart to todayInTimezone: a browser has no
// tenant record to consult, and toISOString() would report the UTC day, which
// is already tomorrow for a negative-offset user late in the evening.
export function toCalendarDay(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

// Renders a stored calendar day back as the day it was stored as.
//
// ServiceFact.date holds UTC midnight, so the browser's default formatting
// reads it in local time and reports the *previous* day for anyone west of
// UTC: 2026-08-16T00:00Z shows as 15/08 in Sao Paulo. Pinning the format to
// UTC returns the anchor unchanged. Only use this for date-only values; a real
// timestamp should be formatted in the viewer's or tenant's zone.
export function formatCalendarDay(value: Date | string, locale = "pt-BR"): string {
  return new Date(value).toLocaleDateString(locale, { timeZone: "UTC" })
}

export function dayStart(isoDay: string): Date {
  return new Date(`${isoDay}T00:00:00.000Z`)
}

export function dayEnd(isoDay: string): Date {
  return new Date(`${isoDay}T23:59:59.999Z`)
}

export function addDays(day: Date, days: number): Date {
  const next = new Date(day)
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

export function addMonths(day: Date, months: number): Date {
  const next = new Date(day)
  next.setUTCMonth(next.getUTCMonth() + months)
  return next
}

export function addYears(day: Date, years: number): Date {
  const next = new Date(day)
  next.setUTCFullYear(next.getUTCFullYear() + years)
  return next
}

// Start of the tenant's current day, as the UTC-midnight anchor used in storage.
export function startOfTenantToday(timeZone: string, now: Date = new Date()): Date {
  return dayStart(todayInTimezone(timeZone, now))
}
