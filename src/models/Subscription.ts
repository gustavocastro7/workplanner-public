import mongoose, { Document, Schema } from "mongoose"

export type SubscriptionStatus = "trial" | "active" | "overdue" | "suspended" | "canceled"
export type PaymentMethod = "stripe" | "mercado_pago" | "asaas" | "manual"

export interface ISubscription extends Document {
  tenantId: mongoose.Types.ObjectId
  plan: string
  status: SubscriptionStatus
  paymentMethod?: PaymentMethod
  externalSubscriptionId?: string
  currentPeriodStart: Date
  currentPeriodEnd: Date
  canceledAt?: Date
  trialEndsAt?: Date
  // Constitution III case 1: Schema.Types.Mixed for provider-specific fields
  // (Stripe/Mercado Pago/Asaas payloads vary per provider and aren't modeled).
  metadata?: Record<string, unknown>
  createdAt: Date
  updatedAt: Date
}

const SubscriptionSchema = new Schema<ISubscription>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, unique: true, index: true },
    plan: { type: String, required: true, default: "starter" },
    status: {
      type: String,
      enum: ["trial", "active", "overdue", "suspended", "canceled"],
      default: "trial",
      index: true,
    },
    paymentMethod: { type: String, enum: ["stripe", "mercado_pago", "asaas", "manual"] },
    externalSubscriptionId: { type: String },
    currentPeriodStart: { type: Date, required: true },
    currentPeriodEnd: { type: Date, required: true },
    canceledAt: { type: Date },
    trialEndsAt: { type: Date },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
)

export default mongoose.models.Subscription || mongoose.model<ISubscription>("Subscription", SubscriptionSchema)