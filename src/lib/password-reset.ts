import crypto from "crypto"
import User from "@/models/User"
import { sendTrackedEmail } from "@/lib/email"

const TOKEN_TTL_MS = 60 * 60 * 1000 // 1 hour

function hashToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex")
}

function resetEmailHtml(name: string, resetUrl: string) {
  return `
    <div style="font-family: system-ui, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1f2937;">Redefinição de senha</h2>
      <p>Olá <strong>${name}</strong>,</p>
      <p>Recebemos uma solicitação para redefinir sua senha no WorkPlanner. Clique no link abaixo para criar uma nova senha (válido por 1 hora):</p>
      <p><a href="${resetUrl}" style="color: #2563eb;">${resetUrl}</a></p>
      <p>Se você não solicitou isso, pode ignorar este email com segurança.</p>
      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;" />
      <p style="color: #6b7280; font-size: 14px;">WorkPlanner - Gestão de Agendamentos</p>
    </div>
  `
}

// FR-023: request-a-reset step. Always resolves without revealing whether
// the email exists, to avoid user enumeration.
export async function requestPasswordReset(email: string, appBaseUrl: string) {
  const user = await User.findOne({ email })
  if (!user || !user.isActive) {
    return
  }

  const token = crypto.randomBytes(32).toString("hex")
  user.resetPasswordTokenHash = hashToken(token)
  user.resetPasswordExpires = new Date(Date.now() + TOKEN_TTL_MS)
  await user.save()

  const resetUrl = `${appBaseUrl}/auth/reset-password?token=${token}`
  const tenantId = user.activeTenant || user.tenants[0]?.tenantId

  if (tenantId) {
    await sendTrackedEmail({
      tenantId,
      to: user.email,
      type: "password_reset",
      subject: "Redefinição de senha - WorkPlanner",
      html: resetEmailHtml(user.name, resetUrl),
    })
  }
}

// FR-023: consumes the token (single use) and sets the new password.
export async function resetPassword(token: string, newPassword: string) {
  const tokenHash = hashToken(token)
  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpires: { $gt: new Date() },
  }).select("+resetPasswordTokenHash +resetPasswordExpires")

  if (!user) {
    return { success: false as const, error: "Invalid or expired reset token" }
  }

  user.password = newPassword
  user.resetPasswordTokenHash = undefined
  user.resetPasswordExpires = undefined
  await user.save()

  // userId is returned so the caller can record the reset (D-012); the route
  // has only the opaque token and no other way to identify the account.
  return { success: true as const, userId: user._id }
}
