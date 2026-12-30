import mongoose, { Document, Schema } from "mongoose"

export interface IClient extends Document {
  tenantId: mongoose.Types.ObjectId
  name: string
  businessName?: string
  document?: string
  email?: string
  phone?: string
  status: "active" | "inactive"
  notes?: string
  createdAt: Date
  updatedAt: Date
}

const ClientSchema = new Schema<IClient>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true },
    businessName: { type: String },
    document: { type: String },
    email: { type: String },
    phone: { type: String },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
    notes: { type: String },
  },
  { timestamps: true }
)

ClientSchema.index({ tenantId: 1, email: 1 })
ClientSchema.index({ tenantId: 1, document: 1 })

export default mongoose.models.Client || mongoose.model<IClient>("Client", ClientSchema)