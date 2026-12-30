import crypto from "node:crypto"
import User, { type ITenantRef, type IUser } from "@/models/User"
import { sendTrackedEmail } from "@/lib/email"
import { logAction } from "@/lib/audit"
import { AppError } from "@/lib/http-errors"

export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const MIN_PASSWORD_LENGTH = 8

function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex")
}

export function hashInviteToken(token: string) {
  return hashToken(token)
}

export function createInviteToken(now = new Date()) {
  const token = crypto.randomBytes(32).toString("hex")
  return { token, hash: hashToken(token), expiresAt: new Date(now.getTime() + INVITE_TTL_MS) }
}

export function buildInviteUrl(appBaseUrl: string, token: string) {
  return `${appBaseUrl.replace(/\/$/, "")}/auth/accept-invite?token=${encodeURIComponent(token)}`
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({
    "&": "&#38;",
    "<": "&#60;",
    ">": "&#62;",
    '"': "&#34;",
    "'": "'",
  })[char] as string)
}

export async function sendInviteEmail(params: {
  user: { name: string; email: string }
  tenant: { _id: unknown; name: string }
  token: string
  role: string
  invitedByName?: string
  appBaseUrl: string
  type?: "invite" | "membership_added"
}) {
  const url =
    params.type === "membership_added"
      ? `${params.appBaseUrl.replace(/\/$/, "")}/auth/signin`
      : buildInviteUrl(params.appBaseUrl, params.token)
  const subject = params.type === "membership_added" ? "Você foi adicionado a uma empresa - WorkPlanner" : "Convite para o WorkPlanner"
  const action = params.type === "membership_added" ? "Acesse" : "Aceite o convite"
  const html = `
    <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>${params.type === "membership_added" ? "Você foi adicionado" : "Convite para o WorkPlanner"}</h2>
      <p>Olá <strong>${escapeHtml(params.user.name)}</strong>,</p>
      <p>${escapeHtml(params.invitedByName ?? "Um administrador")} adicionou você à empresa
        <strong>${escapeHtml(params.tenant.name)}</strong> com o papel <strong>${escapeHtml(params.role)}</strong>.</p>
      <p><a href="${url}">${action}</a></p>
      ${params.type === "membership_added" ? "" : "<p>Este link expira em 7 dias e só pode ser usado uma vez.</p>"}
    </div>
  `

  const log = await sendTrackedEmail({
    tenantId: params.tenant._id,
    to: params.user.email,
    type: params.type ?? "invite",
    subject,
    html,
  })

  return log.status === "sent"
}

export async function findInvitation(token: string) {
  const hash = hashToken(token)
  const now = new Date()
  const user = await User.findOne({
    "tenants.inviteTokenHash": hash,
    "tenants.inviteExpiresAt": { $gt: now },
  }).select("+password +tenants.inviteTokenHash")

  if (!user) return null

  const membershipIndex = user.tenants.findIndex(
    (membership: ITenantRef) =>
      membership.inviteTokenHash === hash &&
      membership.inviteExpiresAt !== undefined &&
      membership.inviteExpiresAt > now
  )

  return membershipIndex < 0 ? null : { user, membershipIndex }
}

export async function acceptInvitation(token: string, input: { name?: string; password?: string }) {
  const found = await findInvitation(token)
  if (!found) throw new AppError(400, "Convite inválido ou expirado")

  const { user, membershipIndex } = found
  const membership = user.tenants[membershipIndex]

  if (!user.isActive) {
    throw new AppError(403, "Esta conta está desativada. Fale com o suporte.")
  }

  if (!user.password) {
    if (!input.password || input.password.length < MIN_PASSWORD_LENGTH) {
      throw new AppError(400, `A senha deve ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres`)
    }
    user.password = input.password
  }

  if (input.name?.trim()) user.name = input.name.trim()

  membership.status = "active"
  membership.joinedAt = new Date()
  membership.inviteTokenHash = undefined
  membership.inviteExpiresAt = undefined

  if (!user.activeTenant && membership.tenantId) user.activeTenant = membership.tenantId

  await user.save()

  await logAction({
    tenantId: membership.tenantId,
    userId: user._id,
    action: "invite_accepted",
    entity: "User",
    entityId: user._id,
    newData: { role: membership.role, status: "active" },
  })

  return { user, tenantId: membership.tenantId?.toString() ?? "" }
}