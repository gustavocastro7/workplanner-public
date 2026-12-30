import User, { type ITenantRef } from "@/models/User"
import Tenant from "@/models/Tenant"
import { Provider } from "@/models/Provider"
import Location from "@/models/Location"
import { requestPasswordReset } from "@/lib/password-reset"
import { logAction } from "@/lib/audit"
import { AppError } from "@/lib/http-errors"
import { escapeRegex, statusOf, type LinkedEntityDto } from "@/lib/memberships"

export interface GlobalMembershipDto {
  tenantId: string
  tenantName: string
  role: string
  status: string
  joinedAt?: string
  invitedAt?: string
  inviteExpiresAt?: string
  linkedEntities: LinkedEntityDto[]
}

export interface GlobalUserDto {
  _id: string
  name: string
  email: string
  phone?: string
  isActive: boolean
  lastLoginAt?: string
  createdAt: string
  memberships: GlobalMembershipDto[]
}

export async function listGlobalUsers(filters: {
  search?: string
  tenantId?: string
  role?: string
  status?: string
  accountActive?: boolean
  page?: number
  limit?: number
}) {
  const page = Math.max(1, filters.page ?? 1)
  const limit = Math.min(100, Math.max(1, filters.limit ?? 20))
  const query: Record<string, unknown> = {}

  if (filters.search) {
    const regex = new RegExp(escapeRegex(filters.search), "i")
    query.$or = [{ name: regex }, { email: regex }]
  }
  if (filters.accountActive !== undefined) query.isActive = filters.accountActive

  const memberMatch: Record<string, unknown> = {}
  if (filters.tenantId) memberMatch.tenantId = filters.tenantId
  if (filters.role) memberMatch.role = filters.role
  if (filters.status === "active") {
    memberMatch.$or = [{ status: "active" }, { status: { $exists: false } }]
  } else if (filters.status) {
    memberMatch.status = filters.status
  }
  if (Object.keys(memberMatch).length > 0) query.tenants = { $elemMatch: memberMatch }

  const [docs, total] = await Promise.all([
    User.find(query).sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(query),
  ])

  const tenantIds = [...new Set(docs.flatMap((doc) => doc.tenants.map((m: ITenantRef) => String(m.tenantId))))]
  const userIds = docs.map((doc) => doc._id)

  const [tenants, providers, locations] = await Promise.all([
    Tenant.find({ _id: { $in: tenantIds } }).select("name").lean(),
    Provider.find({ tenantId: { $in: tenantIds }, userId: { $in: userIds } })
      .select("_id name tenantId userId")
      .lean(),
    Location.find({ tenantId: { $in: tenantIds }, ownerUserId: { $in: userIds } })
      .select("_id name tenantId ownerUserId")
      .lean(),
  ])

  const tenantName = new Map(tenants.map((tenant) => [String(tenant._id), tenant.name]))
  const linked = new Map<string, LinkedEntityDto[]>()
  const addLinked = (tenantId: unknown, userId: unknown, entity: LinkedEntityDto) => {
    const key = `${String(tenantId)}:${String(userId)}`
    linked.set(key, [...(linked.get(key) ?? []), entity])
  }
  for (const provider of providers) {
    addLinked(provider.tenantId, provider.userId, { type: "provider", id: String(provider._id), name: provider.name })
  }
  for (const location of locations) {
    addLinked(location.tenantId, location.ownerUserId, {
      type: "location",
      id: String(location._id),
      name: location.name,
    })
  }

  const users: GlobalUserDto[] = docs.map((doc) => ({
    _id: String(doc._id),
    name: doc.name,
    email: doc.email,
    phone: doc.phone,
    isActive: doc.isActive,
    lastLoginAt: doc.lastLoginAt?.toISOString(),
    createdAt: doc.createdAt.toISOString(),
    memberships: doc.tenants
      .filter((membership: ITenantRef) => membership.tenantId)
      .map((membership: ITenantRef) => ({
        tenantId: String(membership.tenantId),
        tenantName: tenantName.get(String(membership.tenantId)) ?? "",
        role: membership.role,
        status: statusOf(membership),
        joinedAt: membership.joinedAt?.toISOString(),
        invitedAt: membership.invitedAt?.toISOString(),
        inviteExpiresAt: membership.inviteExpiresAt?.toISOString(),
        linkedEntities: linked.get(`${String(membership.tenantId)}:${String(doc._id)}`) ?? [],
      })),
  }))

  return { users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } }
}

function toUserSummary(user: {
  _id: unknown
  name: string
  email: string
  phone?: string
  isActive: boolean
  lastLoginAt?: Date
}) {
  return {
    _id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt?.toISOString(),
  }
}

export async function updateGlobalUser(input: {
  userId: string
  actorId: string
  changes: { isActive?: boolean; name?: string; phone?: string }
}) {
  const user = await User.findById(input.userId)
  if (!user) throw new AppError(404, "Usuário não encontrado")
  if (input.changes.isActive === false && String(user._id) === input.actorId) {
    throw new AppError(409, "Você não pode desativar a própria conta")
  }

  const before = { isActive: user.isActive, name: user.name, phone: user.phone }
  if (input.changes.name !== undefined) user.name = input.changes.name.trim()
  if (input.changes.phone !== undefined) user.phone = input.changes.phone.trim()
  if (input.changes.isActive !== undefined) user.isActive = input.changes.isActive
  await user.save()

  const action =
    input.changes.isActive === false
      ? "account_deactivated"
      : input.changes.isActive === true
        ? "account_reactivated"
        : "membership_updated"

  await logAction({
    userId: input.actorId,
    action,
    entity: "User",
    entityId: user._id,
    oldData: before,
    newData: { isActive: user.isActive, name: user.name, phone: user.phone },
  })

  return { user: toUserSummary(user) }
}

export async function resetGlobalUserPassword(input: {
  userId: string
  actorId: string
  appBaseUrl: string
}) {
  const user = await User.findById(input.userId).select("+password")
  if (!user) throw new AppError(404, "Usuário não encontrado")
  if (!user.isActive) throw new AppError(409, "Ative a conta antes de redefinir a senha")
  if (!user.password) throw new AppError(409, "Esta conta ainda não tem senha; use o convite")

  const result = await requestPasswordReset(user.email, input.appBaseUrl)
  await logAction({
    userId: input.actorId,
    action: "password_reset",
    entity: "User",
    entityId: user._id,
  })
  return result
}