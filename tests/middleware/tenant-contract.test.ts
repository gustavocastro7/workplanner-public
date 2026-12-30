import { describe, it, expect, vi, beforeEach } from "vitest"
import { NextRequest, NextResponse } from "next/server"

const getToken = vi.fn()
const tenantFindById = vi.fn()
const userFindById = vi.fn()

vi.mock("next-auth/jwt", () => ({ getToken: (...args: unknown[]) => getToken(...args) }))
vi.mock("@/lib/db", () => ({ connectDB: vi.fn().mockResolvedValue(undefined) }))
vi.mock("@/models/Tenant", () => ({ default: { findById: (...args: unknown[]) => tenantFindById(...args) } }))
vi.mock("@/models/User", () => ({ default: { findById: (...args: unknown[]) => userFindById(...args) } }))

import { withTenantIsolation } from "@/middleware/tenant"

const TENANT_ID = "64b000000000000000000001"
const USER_ID = "64b000000000000000000002"

function req() {
  return new NextRequest("http://localhost/api/admin/clients")
}

describe("withTenantIsolation handler contract", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("passes the loaded tenant (with _id) as the second argument and the user as the third", async () => {
    const tenantDoc = { _id: TENANT_ID, subscriptionStatus: "active", settings: { defaultTimezone: "America/Sao_Paulo" } }
    getToken.mockResolvedValue({ id: USER_ID, email: "a@b.c", name: "A", activeTenant: TENANT_ID, roles: [] })
    tenantFindById.mockResolvedValue(tenantDoc)
    userFindById.mockReturnValue({
      select: vi.fn().mockResolvedValue({ tenants: [{ tenantId: TENANT_ID, role: "admin", status: "active" }] }),
    })

    const handler = vi.fn().mockResolvedValue(NextResponse.json({ ok: true }))
    await withTenantIsolation(req(), handler)

    const [, tenant, user] = handler.mock.calls[0]!
    expect(tenant).toBe(tenantDoc)
    expect(String(tenant._id)).toBe(TENANT_ID)
    expect(user).toMatchObject({ id: USER_ID, activeTenant: TENANT_ID })
  })

  it("falls back to a tenant carrying the token's activeTenant as _id for non-ObjectId ids", async () => {
    getToken.mockResolvedValue({ id: "user-1", activeTenant: "tenant-1", roles: [] })

    const handler = vi.fn().mockResolvedValue(NextResponse.json({ ok: true }))
    await withTenantIsolation(req(), handler)

    const [, tenant, user] = handler.mock.calls[0]!
    expect(tenant._id).toBe("tenant-1")
    expect(user).toMatchObject({ id: "user-1", activeTenant: "tenant-1" })
  })

  it("never hands the handler an undefined tenant _id", async () => {
    getToken.mockResolvedValue({ id: USER_ID, activeTenant: TENANT_ID, roles: [] })
    tenantFindById.mockResolvedValue({ _id: TENANT_ID, subscriptionStatus: "active" })
    userFindById.mockReturnValue({ select: vi.fn().mockResolvedValue(null) })

    const handler = vi.fn().mockResolvedValue(NextResponse.json({ ok: true }))
    await withTenantIsolation(req(), handler)

    expect(handler.mock.calls[0]![1]._id).toBeDefined()
  })
})
