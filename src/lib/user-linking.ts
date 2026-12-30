import User from "@/models/User"
import type { UserRole, ITenantRef } from "@/models/User"

interface LinkUserParams {
  tenantId: unknown
  role: UserRole
  name?: string
  email: string
  password?: string
}

// FR-025/FR-033/FR-034: attaches an existing User (by email) to this tenant
// with the given role, or creates a new one — the on-ramp for provider and
// location-owner accounts, which previously had no UI path at all.
export async function linkUserToTenant({ tenantId, role, name, email, password }: LinkUserParams) {
  const existing = await User.findOne({ email })

  if (existing) {
    // Deactivated accounts cannot be linked
    if (!existing.isActive) {
      throw new Error("Account is deactivated")
    }

    // Enforce one membership per tenant — find or create the single entry
    const existingMembership = existing.tenants.find(
      (m: ITenantRef) => m.tenantId?.toString() === String(tenantId)
    )

    if (existingMembership) {
      // Legacy link without status → normalize to active; otherwise keep existing status
      if (!existingMembership.status) {
        existingMembership.status = "active"
      }
      // Ensure role is correct if it changed
      existingMembership.role = role
      if (!existing.activeTenant) {
        existing.activeTenant = tenantId as never
      }
    } else {
      // New link to this tenant
      existing.tenants.push({ tenantId, role, status: "active", joinedAt: new Date() } as never)
      if (!existing.activeTenant) {
        existing.activeTenant = tenantId as never
      }
    }
    await existing.save()
    return { user: existing, created: false }
  }

  if (!name || !password) {
    throw new Error("name and password are required to create a new user account")
  }

  const created = await new User({
    name,
    email,
    password,
    isActive: true,
    tenants: [{ tenantId, role, status: "active", joinedAt: new Date() }],
    activeTenant: tenantId,
  }).save()

  return { user: created, created: true }
}
