import { addDays, dayStart } from "@/lib/timezone"

// D-011: MVP recurrence is weekly or monthly only. Occurrences are expanded
// immediately at creation (2-RESEARCH.md §4.3) rather than computed on read, so
// every occurrence is an ordinary appointment that can be rescheduled, assigned
// or canceled on its own.

export type RecurrenceFrequency = "weekly" | "monthly"

export interface Recurrence {
  frequency: RecurrenceFrequency
  interval: number
  until?: string | undefined
}

// Expansion is bounded twice over: never past a year out, and never more rows
// than a year of weekly occurrences could produce. Without a cap a typo in
// `interval` could fill the collection.
export const MAX_MONTHS_AHEAD = 12
export const MAX_OCCURRENCES = 60

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
}

// Calendar months, anchored on the *original* day of month. Stepping
// iteratively would let a clamp stick: Jan 31 -> Feb 28 -> Mar 28, when the
// series should return to the 31st whenever the month allows it.
function addMonthsFromAnchor(anchorDay: string, months: number): string {
  const [year, month, day] = anchorDay.split("-").map(Number)
  const absoluteMonth = month - 1 + months
  const targetYear = year + Math.floor(absoluteMonth / 12)
  const targetMonth = ((absoluteMonth % 12) + 12) % 12
  const clampedDay = Math.min(day, daysInMonth(targetYear, targetMonth))
  return toIsoDay(targetYear, targetMonth + 1, clampedDay)
}

function toIsoDay(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

export function validateRecurrence(recurrence: unknown): { ok: true; value: Recurrence } | { ok: false; error: string } {
  if (typeof recurrence !== "object" || recurrence === null) {
    return { ok: false, error: "recurrence must be an object" }
  }
  const { frequency, interval, until } = recurrence as Record<string, unknown>

  if (frequency !== "weekly" && frequency !== "monthly") {
    return { ok: false, error: "recurrence.frequency must be 'weekly' or 'monthly'" }
  }
  if (!Number.isInteger(interval) || (interval as number) < 1) {
    return { ok: false, error: "recurrence.interval must be a positive integer" }
  }
  if (until !== undefined && until !== null && (typeof until !== "string" || !ISO_DAY.test(until))) {
    return { ok: false, error: "recurrence.until must be a YYYY-MM-DD date" }
  }

  return {
    ok: true,
    value: {
      frequency,
      interval: interval as number,
      until: typeof until === "string" ? until : undefined,
    },
  }
}

// Returns every calendar day in the series, starting with `startDay` itself.
// The result always contains at least the start day, so a caller can treat a
// one-off and a series through the same path.
export function expandOccurrences(startDay: string, recurrence: Recurrence): string[] {
  if (!ISO_DAY.test(startDay)) {
    throw new Error(`startDay must be a YYYY-MM-DD date, received: ${startDay}`)
  }

  const horizon = addMonthsFromAnchor(startDay, MAX_MONTHS_AHEAD)
  // The cap wins over a caller-supplied `until` that reaches further out.
  const lastDay = recurrence.until && recurrence.until < horizon ? recurrence.until : horizon

  const days: string[] = []
  for (let step = 0; days.length < MAX_OCCURRENCES; step++) {
    const day =
      recurrence.frequency === "weekly"
        ? toCalendarDayUTC(addDays(dayStart(startDay), step * recurrence.interval * 7))
        : addMonthsFromAnchor(startDay, step * recurrence.interval)

    if (day > lastDay) break
    days.push(day)
  }

  return days
}

// addDays returns a UTC-midnight anchor; read its day back off the UTC parts.
// toCalendarDay reads local parts and would drift on a non-UTC host.
function toCalendarDayUTC(date: Date): string {
  return toIsoDay(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}
