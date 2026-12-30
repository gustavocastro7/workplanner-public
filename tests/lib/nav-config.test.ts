import { describe, it, expect } from "vitest"
import { resolveRole, getTenantName, Role, NAV_CONFIG } from "@/lib/nav-config"

describe("nav-config", () => {
  describe("resolveRole", () => {
    it("returns 'admin' when session is nullish", () => {
      expect(resolveRole(null)).toBe("admin")
      expect(resolveRole(undefined)).toBe("admin")
    })

    it("returns 'superadmin' when session user has superadmin role", () => {
      const session = {
        user: {
          roles: [{ role: "superadmin" }],
          activeTenant: "tenant-1",
        },
      }
      expect(resolveRole(session)).toBe("superadmin")
    })

    it("returns the activeTenant role when not superadmin", () => {
      const session = {
        user: {
          roles: [{ role: "admin", tenantId: "tenant-1" }],
          activeTenant: "tenant-1",
        },
      }
      expect(resolveRole(session)).toBe("admin")
    })

    it("falls back to 'admin' when no roles match activeTenant", () => {
      const session = {
        user: {
          roles: [{ role: "provider", tenantId: "other-tenant" }],
          activeTenant: "tenant-1",
        },
      }
      expect(resolveRole(session)).toBe("admin")
    })
  })

  describe("getTenantName", () => {
    it("returns undefined when session is nullish", () => {
      expect(getTenantName(null)).toBeUndefined()
      expect(getTenantName(undefined)).toBeUndefined()
    })

    it("returns tenant name when session has tenant", () => {
      const session = {
        user: {
          tenant: { name: "Minha Empresa" },
        },
      }
      expect(getTenantName(session)).toBe("Minha Empresa")
    })

    it("returns undefined when user has no tenant", () => {
      const session = {
        user: {
          tenant: undefined,
        },
      }
      expect(getTenantName(session)).toBeUndefined()
    })
  })

  describe("NAV_CONFIG", () => {
    it("has all 4 roles configured", () => {
      expect(NAV_CONFIG).toHaveProperty("admin")
      expect(NAV_CONFIG).toHaveProperty("provider")
      expect(NAV_CONFIG).toHaveProperty("owner")
      expect(NAV_CONFIG).toHaveProperty("superadmin")
    })

    it("gives every item a group and no shortLabel", () => {
      for (const role of Object.keys(NAV_CONFIG) as Role[]) {
        for (const item of NAV_CONFIG[role].items) {
          expect(typeof item.group).toBe("string")
          expect(item.group.length).toBeGreaterThan(0)
          expect(item).not.toHaveProperty("shortLabel")
        }
      }
    })
  })
})