import { describe, it, expect } from "vitest"
import { normalizeUserMemberships } from "@/lib/membership-migration"

describe("normalizeUserMemberships", () => {
  it("fills missing status and joinedAt and keeps a valid activeTenant", () => {
    const createdAt = new Date("2026-01-02T00:00:00Z")
    const result = normalizeUserMemberships({
      createdAt,
      activeTenant: "t2",
      tenants: [
        { tenantId: "t1", role: "admin" },
        { tenantId: "t2", role: "provider", status: "active", joinedAt: createdAt },
      ],
    })

    expect(result.changed).toBe(true)
    expect(result.user.tenants[0]).toMatchObject({ status: "active", joinedAt: createdAt })
    expect(result.user.activeTenant).toBe("t2")
  })

  it("moves activeTenant to the first active membership when the saved one is invalid", () => {
    const result = normalizeUserMemberships({
      createdAt: new Date("2026-01-02T00:00:00Z"),
      activeTenant: "archived-tenant",
      tenants: [
        { tenantId: "t1", role: "admin" },
        { tenantId: "t2", role: "provider", status: "suspended" },
      ],
    })

    expect(result.changed).toBe(true)
    expect(result.user.activeTenant).toBe("t1")
  })

  it("leaves superadmin-only users without an activeTenant", () => {
    const result = normalizeUserMemberships({
      createdAt: new Date("2026-01-02T00:00:00Z"),
      tenants: [{ role: "superadmin" }],
    })

    expect(result.user.activeTenant).toBeUndefined()
  })

  it("is idempotent", () => {
    const user = {
      createdAt: new Date("2026-01-02T00:00:00Z"),
      activeTenant: "t1",
      tenants: [{ tenantId: "t1", role: "admin", status: "active", joinedAt: new Date("2026-01-02T00:00:00Z") }],
    }

    const first = normalizeUserMemberships(user)
    const second = normalizeUserMemberships(first.user)

    expect(first.changed).toBe(false)
    expect(second.changed).toBe(false)
  })
})