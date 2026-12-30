import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextRequest, NextResponse } from "next/server"
import { encode } from "next-auth/jwt"

const SECRET = "test-auth-secret-at-least-32-characters-long"
process.env.AUTH_SECRET = SECRET

vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))

const { withTenantIsolation, withSuperAdmin, createTenantMiddleware } = await import("@/middleware/tenant")

const TENANT = { _id: "tenant-1", subscriptionStatus: "active" }
const CLAIMS = {
  id: "user-1",
  email: "admin@acme.test",
  activeTenant: "tenant-1",
  roles: [
    { tenantId: "tenant-1", role: "admin" },
    { tenantId: "tenant-1", role: "superadmin" },
  ],
}

async function requestWithSession(origin: string, cookieName: string, headers: Record<string, string> = {}) {
  const token = await encode({ token: CLAIMS, secret: SECRET, salt: cookieName })
  return new NextRequest(`${origin}/api/admin/appointments`, {
    headers: { cookie: `${cookieName}=${token}`, ...headers },
  })
}

const okHandler = vi.fn(async () => NextResponse.json({ ok: true }))

beforeEach(() => {
  vi.clearAllMocks()
})

describe("session cookie resolution", () => {
  it("accepts the __Secure- session cookie Auth.js sets over https", async () => {
    const req = await requestWithSession("https://app.example.com", "__Secure-authjs.session-token")

    const res = await withTenantIsolation(req, okHandler)

    expect(res.status).toBe(200)
    expect(okHandler).toHaveBeenCalledWith(
      req,
      expect.objectContaining({ _id: "tenant-1" }),
      expect.objectContaining({ id: "user-1", activeTenant: "tenant-1" })
    )
  })

  it("accepts the __Secure- cookie when TLS is terminated upstream (x-forwarded-proto)", async () => {
    const req = await requestWithSession("http://internal:3000", "__Secure-authjs.session-token", {
      "x-forwarded-proto": "https",
    })

    const res = await withTenantIsolation(req, okHandler)

    expect(res.status).toBe(200)
  })

  it("accepts the plain session cookie over http (local dev)", async () => {
    const req = await requestWithSession("http://localhost:3000", "authjs.session-token")

    const res = await withTenantIsolation(req, okHandler)

    expect(res.status).toBe(200)
  })

  it("rejects a request without a session cookie", async () => {
    const req = new NextRequest("https://app.example.com/api/admin/appointments")

    const res = await withTenantIsolation(req, okHandler)

    expect(res.status).toBe(401)
    expect(okHandler).not.toHaveBeenCalled()
  })

  it("withSuperAdmin accepts the __Secure- cookie over https", async () => {
    const req = await requestWithSession("https://app.example.com", "__Secure-authjs.session-token")

    const res = await withSuperAdmin(req, okHandler)

    expect(res.status).toBe(200)
  })

  it("createTenantMiddleware accepts the __Secure- cookie over https", async () => {
    const req = await requestWithSession("https://app.example.com", "__Secure-authjs.session-token")

    const res = await createTenantMiddleware(["admin"])(req)

    expect(res.status).toBe(200)
  })
})
