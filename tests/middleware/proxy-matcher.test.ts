import { describe, it, expect, vi } from "vitest"

// `@/proxy` imports `@/lib/auth`, which calls the real `next-auth` package at
// module load time. That pulls in `next-auth/lib/env.js`, which imports
// `next/server` in a way Vitest's resolver can't follow outside Next's own
// build pipeline. This test only needs `config.matcher` (a plain string),
// never `auth` itself, so stub it out instead of loading the real package.
vi.mock("@/lib/auth", () => ({ auth: (handler: unknown) => handler }))

const { config } = await import("@/proxy")

function middlewareRuns(pathname: string): boolean {
  // Next.js compiles `matcher` anchored at the start and end of the pathname.
  const anchored = new RegExp(`^${config.matcher[0]}$`)
  return anchored.test(pathname)
}

describe("proxy matcher", () => {
  it("skips the public API (api-key auth, not session-based)", () => {
    expect(middlewareRuns("/api/v1/openapi.json")).toBe(false)
    expect(middlewareRuns("/api/v1/appointments")).toBe(false)
    expect(middlewareRuns("/api/v1/clients/123")).toBe(false)
    expect(middlewareRuns("/api/v1/health")).toBe(false)
  })

  it("skips the PWA manifest and its icons", () => {
    expect(middlewareRuns("/manifest.webmanifest")).toBe(false)
    expect(middlewareRuns("/icons/icon-192.svg")).toBe(false)
    expect(middlewareRuns("/icons/icon-512.svg")).toBe(false)
  })

  it("skips webhook receivers (signature/secret auth, not session-based)", () => {
    expect(middlewareRuns("/api/webhooks/payments")).toBe(false)
    expect(middlewareRuns("/api/webhooks/outbound")).toBe(false)
  })

  it("still gates session-protected admin/provider/owner/superadmin routes", () => {
    expect(middlewareRuns("/admin/dashboard")).toBe(true)
    expect(middlewareRuns("/api/admin/appointments")).toBe(true)
    expect(middlewareRuns("/provider")).toBe(true)
    expect(middlewareRuns("/api/owner/locations")).toBe(true)
    expect(middlewareRuns("/superadmin/tenants")).toBe(true)
  })

  it("still skips the routes already excluded today", () => {
    expect(middlewareRuns("/api/health")).toBe(false)
    expect(middlewareRuns("/api/auth/session")).toBe(false)
    expect(middlewareRuns("/api/cron/daily-agenda")).toBe(false)
    expect(middlewareRuns("/favicon.ico")).toBe(false)
    expect(middlewareRuns("/icons/icon-192.png")).toBe(false)
    expect(middlewareRuns("/auth/signin")).toBe(false)
  })
})
