import mongoose, { Document, Schema } from "mongoose"

export interface IAuditLog extends Document {
  // D-012: optional because account-level events (login, password reset from
  // an emailed token) occur before a workspace is selected. Every event that
  // touches company data still carries one, and tenant-scoped audit queries
  // filter on it as before.
  tenantId?: mongoose.Types.ObjectId
  userId: mongoose.Types.ObjectId
  action: string
  entity: string
  entityId: mongoose.Types.ObjectId
  // Constitution III case 1: Schema.Types.Mixed snapshots of arbitrary
  // documents (Appointment, Provider, etc.) — a specific type would be fiction.
  oldData?: Record<string, unknown>
  newData?: Record<string, unknown>
  ipAddress?: string
  userAgent?: string
  createdAt: Date
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    action: { type: String, required: true, index: true },
    entity: { type: String, required: true },
    entityId: { type: Schema.Types.ObjectId, required: true },
    oldData: { type: Schema.Types.Mixed },
    newData: { type: Schema.Types.Mixed },
    ipAddress: { type: String },
    userAgent: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)

AuditLogSchema.index({ tenantId: 1, createdAt: -1 })
AuditLogSchema.index({ tenantId: 1, entity: 1, entityId: 1 })
AuditLogSchema.index({ tenantId: 1, userId: 1 })
// Account-level events carry no tenant, so they are only reachable by user.
AuditLogSchema.index({ userId: 1, createdAt: -1 })

export default mongoose.models.AuditLog || mongoose.model<IAuditLog>("AuditLog", AuditLogSchema)