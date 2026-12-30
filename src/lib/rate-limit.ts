const store = new Map<string, { count: number; resetAt: number }>()

export const RATE_LIMIT_DEFAULT = 100
export const RATE_LIMIT_WINDOW_MS = 60_000

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  limit: number
  resetAt: number
}

export function checkLimit(
  key: string,
  limit: number = RATE_LIMIT_DEFAULT,
  windowMs: number = RATE_LIMIT_WINDOW_MS
): RateLimitResult {
  const now = Date.now()
  const entry = store.get(key)

  if (!entry || now >= entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, remaining: limit - 1, limit, resetAt: now + windowMs }
  }

  entry.count += 1

  if (entry.count > limit) {
    return { allowed: false, remaining: 0, limit, resetAt: entry.resetAt }
  }

  return { allowed: true, remaining: limit - entry.count, limit, resetAt: entry.resetAt }
}

export function resetLimit(key: string): void {
  store.delete(key)
}

// Periodic cleanup to prevent memory leaks in long-running processes
// Runs every 5 minutes, removes expired entries
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000

if (typeof globalThis !== "undefined") {
  const g = globalThis as unknown as { _rateLimitCleanupTimer?: ReturnType<typeof setInterval> }
  if (!g._rateLimitCleanupTimer) {
    g._rateLimitCleanupTimer = setInterval(() => {
      const now = Date.now()
      for (const [key, entry] of store) {
        if (now >= entry.resetAt) {
          store.delete(key)
        }
      }
    }, CLEANUP_INTERVAL_MS)

    if (g._rateLimitCleanupTimer && typeof g._rateLimitCleanupTimer === "object" && "unref" in g._rateLimitCleanupTimer) {
      g._rateLimitCleanupTimer.unref()
    }
  }
}
