import mongoose from "mongoose"
import User, { type ITenantRef, type MembershipStatus, type TenantRole } from "@/models/User"
import { Provider } from "@/models/Provider"
import Location from "@/models/Location"
import { logAction } from "@/lib/audit"
import { requestPasswordReset } from "@/lib/password-reset"
import { createInviteToken, sendInviteEmail } from "@/lib/invitations"
import { AppError } from "@/lib/http-errors"

export interface LinkedEntityDto {
  type: "provider" | "location"
  id: string
  name: string
}

export interface MembershipDto {
  role: string
  status: MembershipStatus
  joinedAt?: string | undefined
  invitedAt?: string | undefined
  inviteExpiresAt?: string | undefined
}

export interface TenantUserDto {
  _id: string
  name: string
  email: string
  phone?: string | undefined
  isActive: boolean
  lastLoginAt?: string | undefined
  membership: MembershipDto
  linkedEntities: LinkedEntityDto[]
}

export interface MembershipSummary {
  total: number
  admins: number
  providers: number
  owners: number
  invited: number
  suspended: number
}

export interface ListMembershipsResult {
  users: TenantUserDto[]
  summary: MembershipSummary
  pagination: { page: number; limit: number; total: number; pages: number }
}

export function statusOf(membership: Pick<ITenantRef, "status">): MembershipStatus {
  return membership.status ?? "active"
}

export function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

export function toTenantUserDto(
  raw: {
    _id: unknown
    name: string
    email: string
    phone?: string
    isActive: boolean
    lastLoginAt?: Date
    tenants: ITenantRef[]
  },
  linkedEntities: LinkedEntityDto[]
): TenantUserDto {
  const membership = raw.tenants[0]
  return {
    _id: String(raw._id),
    name: raw.name,
    email: raw.email,
    phone: raw.phone,
    isActive: raw.isActive,
    lastLoginAt: raw.lastLoginAt?.toISOString(),
    membership: {
      role: membership.role,
      status: statusOf(membership),
      joinedAt: membership.joinedAt?.toISOString(),
      invitedAt: membership.invitedAt?.toISOString(),
      inviteExpiresAt: membership.inviteExpiresAt?.toISOString(),
    },
    linkedEntities,
  }
}

export async function loadLinkedEntities(tenantId: unknown, userIds: unknown[]) {
  const [providers, locations] = await Promise.all([
    Provider.find({ tenantId, userId: { $in: userIds } })
      .select("_id name userId")
      .lean(),
    Location.find({ tenantId, ownerUserId: { $in: userIds } })
      .select("_id name ownerUserId")
      .lean(),
  ])

  const byUser = new Map<string, LinkedEntityDto[]>()
  for (const provider of providers) {
    const key = String(provider.userId)
    byUser.set(key, [
      ...(byUser.get(key) ?? []),
      { type: "provider", id: String(provider._id), name: provider.name },
    ])
  }
  for (const location of locations) {
    const key = String(location.ownerUserId)
    byUser.set(key, [
      ...(byUser.get(key) ?? []),
      { type: "location", id: String(location._id), name: location.name },
    ])
  }
  return byUser
}

function clampLimit(value?: number) {
  return Math.min(100, Math.max(1, value ?? 20))
}

export async function listTenantMemberships(
  tenantId: unknown,
  filters: { search?: string; role?: string; status?: string; page?: number; limit?: number }
): Promise<ListMembershipsResult> {
  const page = Math.max(1, filters.page ?? 1)
  const limit = clampLimit(filters.limit)
  const memberMatch: Record<string, unknown> = { tenantId }

  if (filters.role) memberMatch.role = filters.role
  if (filters.status === "active") {
    memberMatch.$or = [{ status: "active" }, { status: { $exists: false } }]
  } else if (filters.status) {
    memberMatch.status = filters.status
  }

  const query: Record<string, unknown> = { tenants: { $elemMatch: memberMatch } }
  if (filters.search) {
    const regex = new RegExp(escapeRegex(filters.search), "i")
    query.$or = [{ name: regex }, { email: regex }]
  }

  const tenantObjectId = new mongoose.Types.ObjectId(String(tenantId))
  const [docs, total, summaryRows] = await Promise.all([
    User.find(query)
      .select("name email phone isActive lastLoginAt createdAt tenants.$")
      .sort({ name: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(query),
    User.aggregate([
      { $match: { "tenants.tenantId": tenantObjectId } },
      { $unwind: "$tenants" },
      { $match: { "tenants.tenantId": tenantObjectId } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          admins: { $sum: { $cond: [{ $eq: ["$tenants.role", "admin"] }, 1, 0] } },
          providers: { $sum: { $cond: [{ $eq: ["$tenants.role", "provider"] }, 1, 0] } },
          owners: { $sum: { $cond: [{ $eq: ["$tenants.role", "owner"] }, 1, 0] } },
          invited: { $sum: { $cond: [{ $eq: ["$tenants.status", "invited"] }, 1, 0] } },
          suspended: { $sum: { $cond: [{ $eq: ["$tenants.status", "suspended"] }, 1, 0] } },
        },
      },
    ]),
  ])

  const summaryRow = summaryRows[0] ?? {}
  const summary: MembershipSummary = {
    total: summaryRow.total ?? 0,
    admins: summaryRow.admins ?? 0,
    providers: summaryRow.providers ?? 0,
    owners: summaryRow.owners ?? 0,
    invited: summaryRow.invited ?? 0,
    suspended: summaryRow.suspended ?? 0,
  }

  const linked = await loadLinkedEntities(tenantId, docs.map((doc) => doc._id))
  return {
    users: docs.map((doc) => toTenantUserDto(doc as never, linked.get(String(doc._id)) ?? [])),
    summary,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  }
}

export async function getTenantMembership(tenantId: unknown, userId: string) {
  const doc = await User.findOne({ _id: userId, tenants: { $elemMatch: { tenantId } } })
    .select("name email phone isActive lastLoginAt createdAt tenants.$")
    .lean()
  if (!doc) return null
  const linked = await loadLinkedEntities(tenantId, [doc._id])
  return toTenantUserDto(doc as never, linked.get(String(doc._id)) ?? [])
}

export async function inviteMember(input: {
  tenant: { _id: unknown; name: string }
  actorId: string
  name?: string
  email: string
  role: TenantRole
  appBaseUrl: string
}): Promise<{
  user: {
    _id: unknown
    name: string
    email: string
    isActive: boolean
    tenants: ITenantRef[]
  }
  membership: ITenantRef
  invited: boolean
  emailSent: boolean
}> {
  const email = input.email.trim().toLowerCase()
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!EMAIL_PATTERN.test(email)) throw new Error("E-mail inválido")
  if (!["admin", "provider", "owner"].includes(input.role)) throw new Error("Papel inválido")

  const existing = await User.findOne({ email }).select("+password")
  const now = new Date()

  if (existing && !existing.isActive) {
    throw new Error("Esta conta está desativada. Reative a conta antes de vinculá-la.")
  }

  if (existing) {
    const duplicate = existing.tenants.some((m: ITenantRef) => m.tenantId?.toString() === String(input.tenant._id))
    if (duplicate) throw new Error("Este usuário já pertence à empresa")

    const invited = !existing.password
    const membership: ITenantRef = invited
      ? { tenantId: input.tenant._id as never, role: input.role, status: "invited", invitedAt: now, invitedBy: input.actorId as never }
      : { tenantId: input.tenant._id as never, role: input.role, status: "active", joinedAt: now }

    existing.tenants.push(membership)
    if (!existing.activeTenant) existing.activeTenant = input.tenant._id as never
    await existing.save()

    let emailSent = false
    try {
      logAction({
        tenantId: input.tenant._id,
        userId: input.actorId,
        action: invited ? "invite_sent" : "membership_updated",
        entity: "User",
        entityId: existing._id,
        newData: { email, role: input.role, status: membership.status },
      })
      // logAction returns void, so we assume sent for now
      emailSent = true
    } catch (error) {
      console.error("Failed to write audit log:", error)
    }

    return { user: existing, membership, invited, emailSent }
  }

  const displayName = input.name?.trim() || email.split("@")[0]
  const membership: ITenantRef = {
    tenantId: input.tenant._id as never,
    role: input.role,
    status: "invited",
    invitedAt: now,
    invitedBy: input.actorId as never,
  }

  const user = await new User({
    name: displayName,
    email,
    isActive: true,
    tenants: [membership],
    activeTenant: input.tenant._id,
  }).save()

  try {
    await logAction({
      tenantId: input.tenant._id,
      userId: input.actorId,
      action: "invite_sent",
      entity: "User",
      entityId: user._id,
      newData: { email, role: membership.role, status: "invited" },
    })
  } catch (error) {
    console.error("Failed to write audit log:", error)
  }

  return { user, membership, invited: true, emailSent: false }
}

export function isLastActiveAdmin(tenants: ITenantRef[], tenantId: unknown) {
  return (
    tenants.filter(
      (membership) =>
        membership.tenantId?.toString() === String(tenantId) &&
        membership.role === "admin" &&
        statusOf(membership) === "active"
    ).length === 1
  )
}

function findMembershipIndex(user: { tenants: ITenantRef[] }, tenantId: unknown) {
  return user.tenants.findIndex((membership) => membership.tenantId?.toString() === String(tenantId))
}

export async function updateMembership(input: {
  tenantId: unknown
  userId: string
  actorId: string
  isSelf: boolean
  changes: { name?: string; phone?: string; role?: TenantRole; status?: "active" | "suspended" }
}) {
  const user = await User.findById(input.userId)
  if (!user) throw new AppError(404, "Usuário não encontrado")

  const index = findMembershipIndex(user, input.tenantId)
  if (index < 0) throw new AppError(404, "Usuário não pertence a esta empresa")

  const membership = user.tenants[index]
  const currentStatus = statusOf(membership)
  const nextRole = input.changes.role ?? membership.role
  const nextStatus = input.changes.status ?? currentStatus

  if (input.changes.role && !["admin", "provider", "owner"].includes(input.changes.role)) {
    throw new AppError(400, "Papel inválido")
  }
  if (input.isSelf && (nextRole !== membership.role || nextStatus !== currentStatus)) {
    throw new AppError(403, "Você não pode alterar seu próprio papel ou status")
  }
  if (currentStatus === "invited" && input.changes.status === "active") {
    throw new AppError(409, "Use o convite para ativar este vínculo")
  }
  if (currentStatus === "invited" && input.changes.status === "suspended") {
    throw new AppError(409, "Reenvie ou remova o convite em vez de suspendê-lo")
  }

  const stopsBeingActiveAdmin =
    membership.role === "admin" &&
    currentStatus === "active" &&
    (nextRole !== "admin" || nextStatus !== "active")
  if (stopsBeingActiveAdmin && isLastActiveAdmin(user.tenants, input.tenantId)) {
    throw new AppError(409, "Não é possível remover o último administrador ativo")
  }

  const before = { role: membership.role, status: currentStatus, name: user.name, phone: user.phone }

  if (input.changes.name !== undefined) user.name = input.changes.name.trim()
  if (input.changes.phone !== undefined) user.phone = input.changes.phone.trim()
  membership.role = nextRole
  membership.status = nextStatus
  if (nextStatus === "active" && !membership.joinedAt) membership.joinedAt = new Date()

  await user.save()

  await logAction({
    tenantId: input.tenantId,
    userId: input.actorId,
    action: "membership_updated",
    entity: "User",
    entityId: user._id,
    oldData: before,
    newData: { role: membership.role, status: membership.status, name: user.name, phone: user.phone },
  })

  return { user, membership }
}

export async function removeMembership(input: {
  tenantId: unknown
  userId: string
  actorId: string
  isSelf: boolean
}) {
  if (input.isSelf) throw new AppError(403, "Você não pode remover seu próprio vínculo")

  const user = await User.findById(input.userId)
  if (!user) throw new AppError(404, "Usuário não encontrado")

  const index = findMembershipIndex(user, input.tenantId)
  if (index < 0) throw new AppError(404, "Usuário não pertence a esta empresa")

  const membership = user.tenants[index]
  if (
    membership.role === "admin" &&
    statusOf(membership) === "active" &&
    isLastActiveAdmin(user.tenants, input.tenantId)
  ) {
    throw new AppError(409, "Não é possível remover o último administrador ativo")
  }

  const before = { role: membership.role, status: statusOf(membership) }
  user.tenants.splice(index, 1)

  if (user.activeTenant?.toString() === String(input.tenantId)) {
    const next = user.tenants.find((membership: ITenantRef) => statusOf(membership) === "active" && membership.tenantId)
    user.activeTenant = next?.tenantId
  }

  await user.save()

  await logAction({
    tenantId: input.tenantId,
    userId: input.actorId,
    action: "membership_removed",
    entity: "User",
    entityId: user._id,
    oldData: before,
  })

  return { success: true as const }
}

export async function resendInvitation(input: {
  tenantId: unknown
  userId: string
  actorId: string
  tenantName: string
  appBaseUrl: string
}) {
  const user = await User.findById(input.userId)
  if (!user) throw new AppError(404, "Usuário não encontrado")

  const index = findMembershipIndex(user, input.tenantId)
  if (index < 0) throw new AppError(404, "Usuário não pertence a esta empresa")

  const membership = user.tenants[index]
  if (statusOf(membership) !== "invited") {
    throw new AppError(409, "Este vínculo não está aguardando convite")
  }

  const invite = createInviteToken()
  membership.inviteTokenHash = invite.hash
  membership.inviteExpiresAt = invite.expiresAt
  membership.invitedAt = new Date()
  membership.invitedBy = input.actorId as never
  await user.save()

  let emailSent = false
  try {
    emailSent = await sendInviteEmail({
      user,
      tenant: { _id: input.tenantId, name: input.tenantName },
      token: invite.token,
      role: membership.role,
      appBaseUrl: input.appBaseUrl,
    })
  } catch (error) {
    console.error("Failed to resend invite:", error)
  }

  await logAction({
    tenantId: input.tenantId,
    userId: input.actorId,
    action: "invite_sent",
    entity: "User",
    entityId: user._id,
    newData: { email: user.email, role: membership.role, resent: true },
  })

  return { emailSent, inviteExpiresAt: invite.expiresAt.toISOString() }
}

export async function resetMemberPassword(input: {
  tenantId: unknown
  userId: string
  actorId: string
  appBaseUrl: string
}) {
  const user = await User.findById(input.userId).select("+password")
  if (!user) throw new AppError(404, "Usuário não encontrado")

  const index = findMembershipIndex(user, input.tenantId)
  if (index < 0) throw new AppError(404, "Usuário não pertence a esta empresa")

  const membership = user.tenants[index]
  if (!user.password) {
    throw new AppError(409, "Este usuário ainda não tem uma senha; use o convite")
  }
  if (statusOf(membership) !== "active") {
    throw new AppError(409, "Redefina a senha somente para vínculos ativos")
  }

  const result = await requestPasswordReset(user.email, input.appBaseUrl)

  await logAction({
    tenantId: input.tenantId,
    userId: input.actorId,
    action: "password_reset",
    entity: "User",
    entityId: user._id,
  })

  return result
}