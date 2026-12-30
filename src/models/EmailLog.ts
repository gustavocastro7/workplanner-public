import mongoose, { Document, Schema } from "mongoose"

export type EmailType = "password_reset" | "welcome" | "notification" | "daily_agenda" | "invite" | "membership_added"
export type EmailStatus = "pending" | "sent" | "failed" | "retrying"

export interface IEmailLog extends Document {
  tenantId: mongoose.Types.ObjectId
  to: string
  type: EmailType
  subject: string
  status: EmailStatus
  attempts: number
  lastError?: string
  sentAt?: Date
  createdAt: Date
  updatedAt: Date
}

const EmailLogSchema = new Schema<IEmailLog>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    to: { type: String, required: true },
    type: {
      type: String,
      enum: ["password_reset", "welcome", "notification", "daily_agenda", "invite", "membership_added"],
      required: true,
    },
    subject: { type: String, required: true },
    status: { type: String, enum: ["pending", "sent", "failed", "retrying"], default: "pending", index: true },
    attempts: { type: Number, default: 0 },
    lastError: { type: String },
    sentAt: { type: Date },
  },
  { timestamps: true }
)

EmailLogSchema.index({ tenantId: 1, status: 1 })
EmailLogSchema.index({ tenantId: 1, createdAt: -1 })

export default mongoose.models.EmailLog || mongoose.model<IEmailLog>("EmailLog", EmailLogSchema)