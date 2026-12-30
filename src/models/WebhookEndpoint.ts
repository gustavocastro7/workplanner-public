import mongoose, { Document, Schema } from "mongoose"

export interface IWebhookEndpoint extends Document {
  tenantId: mongoose.Types.ObjectId
  url: string
  secret: string
  events: string[]
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

const WebhookEndpointSchema = new Schema<IWebhookEndpoint>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    url: { type: String, required: true },
    secret: { type: String, required: true },
    events: { type: [String], required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
)

export default mongoose.models.WebhookEndpoint ||
  mongoose.model<IWebhookEndpoint>("WebhookEndpoint", WebhookEndpointSchema)
