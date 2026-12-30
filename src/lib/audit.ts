import AuditLog from "@/models/AuditLog"

// FR-027 / D-012: critical actions are logged across three areas — auth
// (login, password change, user creation), financial (payments, charges) and
// operational (appointment lifecycle, provider deactivation).
//
// The vocabulary is a union rather than free-form strings so a new call site
// cannot silently invent "statusChange" alongside the existing "status_change"
// and split the audit trail in two.
export const AUDIT_ACTIONS = [
  "user_created",
  "login",
  "password_changed",
  "password_reset",
  "email_changed",
  "created",
  "updated",
  "status_change",
  "deactivated",
  "deleted",
  "financial_transaction",
  "check_in",
  "photo_upload",
  "photo_delete",
  "signature_capture",
  "api_key_created",
  "api_key_revoked",
  "invite_sent",
  "invite_accepted",
  "membership_updated",
  "membership_removed",
  "tenant_updated",
  "tenant_archived",
  "tenant_restored",
  "account_deactivated",
  "account_reactivated",
] as const

export const AUDIT_ENTITIES = ["User", "Appointment", "ServiceFact", "Provider", "FinancialAccount", "Tenant", "Subscription", "ApiKey", "Service"] as const

export type AuditAction = (typeof AUDIT_ACTIONS)[number]
export type AuditEntity = (typeof AUDIT_ENTITIES)[number]

interface LogActionParams {
  // Account-level events (login, password reset via emailed token) happen
  // before any workspace is chosen and legitimately have no tenant. Everything
  // operating on company data must still pass one.
  tenantId?: unknown
  userId: unknown
  action: AuditAction
  entity: AuditEntity
  entityId: unknown
  oldData?: unknown
  newData?: unknown
}

// Fire-and-forget by design — an audit-log write failure must never block the
// action it is recording.
export async function logAction(params: LogActionParams) {
  try {
    await AuditLog.create({
      tenantId: params.tenantId,
      userId: params.userId,
      action: params.action,
      entity: params.entity,
      entityId: params.entityId,
      oldData: params.oldData,
      newData: params.newData,
    })
  } catch (error) {
    console.error("Failed to write audit log:", error)
  }
}