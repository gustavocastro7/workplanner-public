import mongoose, { Document, Schema } from "mongoose"

// Gateways deliver at-least-once: a handler that is slow, or that fails after
// doing its work, gets the same event again. Recording the id under a unique
// index makes the insert itself the lock — a duplicate key means "already
// handled" without a read-then-write race between concurrent deliveries.
export interface IWebhookEvent extends Document {
  provider: string
  eventId: string
  type: string
  tenantId?: mongoose.Types.ObjectId
  createdAt: Date
}

const WebhookEventSchema = new Schema<IWebhookEvent>(
  {
    provider: { type: String, required: true },
    eventId: { type: String, required: true },
    type: { type: String, required: true },
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
)

// Scoped by provider so two gateways cannot collide on a shared id format.
WebhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true })

export default mongoose.models.WebhookEvent || mongoose.model<IWebhookEvent>("WebhookEvent", WebhookEventSchema)
