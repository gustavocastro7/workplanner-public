import nodemailer from "nodemailer"
import EmailLog, { type EmailType } from "@/models/EmailLog"

// Local catch-all SMTP servers (MailHog, Mailpit) don't require auth. Passing
// an `auth` object with empty user/pass still makes nodemailer negotiate
// AUTH PLAIN and fail ("Missing credentials for PLAIN"), so only set it when
// credentials are actually configured.
const smtpUser = process.env.EMAIL_SERVER_USER
const smtpPassword = process.env.EMAIL_SERVER_PASSWORD

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_SERVER_HOST,
  port: Number(process.env.EMAIL_SERVER_PORT || 587),
  secure: false,
  ...(smtpUser && smtpPassword ? { auth: { user: smtpUser, pass: smtpPassword } } : {}),
})

interface EmailOptions {
  to: string
  subject: string
  html: string
  text?: string
}

// nodemailer has unpatched CRLF/header-injection advisories in its SMTP
// transport (GHSA-268h-hp4c-crq3 et al.); reject any header-bound value
// containing CR/LF before it reaches sendMail.
function assertNoHeaderInjection(value: string, field: string) {
  if (/[\r\n]/.test(value)) {
    throw new Error(`Invalid ${field}: must not contain line breaks`)
  }
}

export async function sendEmail({ to, subject, html, text }: EmailOptions) {
  try {
    assertNoHeaderInjection(to, "to")
    assertNoHeaderInjection(subject, "subject")

    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject,
      html,
      text: text || html.replace(/<[^>]*>/g, ""),
    })
    return { success: true, messageId: info.messageId }
  } catch (error) {
    console.error("Email send failed:", error)
    return { success: false, error }
  }
}

const MAX_ATTEMPTS = 3

// FR-030: retries failed sends up to MAX_ATTEMPTS and records delivery
// status/attempt count/last error on an EmailLog row for admin visibility.
export async function sendTrackedEmail(params: {
  tenantId: unknown
  to: string
  type: EmailType
  subject: string
  html: string
}) {
  const log = await EmailLog.create({
    tenantId: params.tenantId,
    to: params.to,
    type: params.type,
    subject: params.subject,
    status: "pending",
    attempts: 0,
  })

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    log.attempts = attempt
    const result = await sendEmail({ to: params.to, subject: params.subject, html: params.html })

    if (result.success) {
      log.status = "sent"
      log.sentAt = new Date()
      await log.save()
      return log
    }

    log.status = attempt < MAX_ATTEMPTS ? "retrying" : "failed"
    log.lastError = result.error instanceof Error ? result.error.message : String(result.error)
    await log.save()
  }

  return log
}