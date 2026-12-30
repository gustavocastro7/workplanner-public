export interface LegacyMembership {
  tenantId?: { toString(): string } | string
  role: string
  status?: string
  joinedAt?: Date
  [key: string]: unknown
}

export interface LegacyUser {
  createdAt?: Date
  activeTenant?: unknown
  tenants?: LegacyMembership[]
}

export function normalizeUserMemberships(user: LegacyUser): { changed: boolean; user: LegacyUser } {
  let changed = false
  const tenants = (user.tenants ?? []).map((membership) => {
    const next = { ...membership }
    if (!next.status) {
      next.status = "active"
      changed = true
    }
    if (!next.joinedAt && user.createdAt) {
      next.joinedAt = user.createdAt
      changed = true
    }
    return next
  })

  const activeIds = new Set(
    tenants.filter((m) => m.status === "active" && m.tenantId).map((m) => String(m.tenantId))
  )

  const current = user.activeTenant ? String(user.activeTenant) : undefined
  let activeTenant = current
  if (!activeTenant || !activeIds.has(activeTenant)) {
    const first = tenants.find((m) => m.status === "active" && m.tenantId)
    activeTenant = first?.tenantId ? String(first.tenantId) : undefined
    if (activeTenant !== current) changed = true
  }

  return { changed, user: { ...user, tenants, activeTenant } }
}