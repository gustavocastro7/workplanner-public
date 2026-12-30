import { describe, it, expect } from "vitest"
import mongoose from "mongoose"
import User from "@/models/User"
import Tenant from "@/models/Tenant"
import EmailLog from "@/models/EmailLog"
import { AUDIT_ACTIONS } from "@/lib/audit"

describe("membership data model", () => {
  it("defaults a tenant membership to active", () => {
    const tenantId = new mongoose.Types.ObjectId()
    const user = new User({ name: "Ana", email: "ana@test.com", tenants: [{ tenantId, role: "admin" }] })

    expect(user.tenants[0].status).toBe("active")
    expect(user.validateSync()).toBeUndefined()
  })

  it("rejects an unknown membership status", () => {
    const tenantId = new mongoose.Types.ObjectId()
    const user = new User({
      name: "Ana",
      email: "ana@test.com",
      tenants: [{ tenantId, role: "admin", status: "bogus" }],
    })

    expect(user.validateSync()?.errors["tenants.0.status"]).toBeDefined()
  })

  it("accepts invite e-mail types", () => {
    const enumValues = (EmailLog.schema.path("type") as unknown as { enumValues: string[] }).enumValues
    expect(enumValues).toEqual(expect.arrayContaining(["invite", "membership_added"]))
  })

  it("exposes the new audit vocabulary", () => {
    expect(AUDIT_ACTIONS).toEqual(
      expect.arrayContaining([
        "invite_sent",
        "invite_accepted",
        "membership_updated",
        "membership_removed",
        "tenant_updated",
        "tenant_archived",
        "tenant_restored",
        "account_deactivated",
        "account_reactivated",
      ])
    )
  })

  it("stores tenant archival metadata", () => {
    const tenant = new Tenant({
      name: "Acme",
      slug: "acme",
      contactEmail: "a@acme.test",
      archivedAt: new Date("2026-10-29"),
      notes: "VIP",
    })

    expect(tenant.validateSync()).toBeUndefined()
    expect(tenant.archivedAt).toBeInstanceOf(Date)
  })
})