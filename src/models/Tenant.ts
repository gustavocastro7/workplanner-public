import mongoose, { Document, Schema } from "mongoose"

export interface ITenant extends Document {
  name: string
  slug: string
  subscriptionStatus: "trial" | "active" | "overdue" | "suspended" | "canceled"
  plan: string
  trialEndsAt?: Date
  subscriptionEndsAt?: Date
  contactEmail: string
  contactPhone?: string
  address?: string
  settings: {
    defaultTimezone: string
    currency: string
    dailyAgendaSendTime: string
    emailNotifications: boolean
  }
  archivedAt?: Date
  createdBy?: mongoose.Types.ObjectId
  notes?: string
  createdAt: Date
  updatedAt: Date
}

const TenantSchema = new Schema<ITenant>(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    subscriptionStatus: {
      type: String,
      enum: ["trial", "active", "overdue", "suspended", "canceled"],
      default: "trial",
    },
    plan: { type: String, default: "starter" },
    trialEndsAt: { type: Date },
    subscriptionEndsAt: { type: Date },
    contactEmail: { type: String, required: true },
    contactPhone: { type: String },
    address: { type: String },
    settings: {
      defaultTimezone: { type: String, default: "America/Sao_Paulo" },
      currency: { type: String, default: "BRL" },
      dailyAgendaSendTime: { type: String, default: "11:00" },
      emailNotifications: { type: Boolean, default: true },
    },
    archivedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
)

TenantSchema.index({ archivedAt: 1 })

export default mongoose.models.Tenant || mongoose.model<ITenant>("Tenant", TenantSchema)