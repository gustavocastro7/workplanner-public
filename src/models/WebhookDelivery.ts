import mongoose, { Document, Schema } from "mongoose"

export interface IWebhookDelivery extends Document {
  tenantId: mongoose.Types.ObjectId
  endpointId: mongoose.Types.ObjectId
  eventId: string
  event: string
  payload: Record<string, unknown>
  status: "pending" | "success" | "failed"
  statusCode?: number
  error?: string
  attempts: number
  nextAttemptAt?: Date
  createdAt: Date
  updatedAt: Date
}

const WebhookDeliverySchema = new Schema<IWebhookDelivery>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    endpointId: { type: Schema.Types.ObjectId, ref: "WebhookEndpoint", required: true },
    eventId: { type: String, required: true, index: true },
    event: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    status: {
      type: String,
      enum: ["pending", "success", "failed"],
      default: "pending",
      index: true,
    },
    statusCode: { type: Number },
    error: { type: String },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, index: true },
  },
  { timestamps: true }
)

// Index for the cron job finding deliveries to retry
WebhookDeliverySchema.index({ status: 1, nextAttemptAt: 1 })

export default mongoose.models.WebhookDelivery ||
  mongoose.model<IWebhookDelivery>("WebhookDelivery", WebhookDeliverySchema)
