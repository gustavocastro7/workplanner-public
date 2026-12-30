import mongoose, { Document, Schema } from "mongoose"

export interface IService extends Document {
  tenantId: mongoose.Types.ObjectId
  name: string
  category: string
  description?: string
  estimatedDuration: number
  defaultPrice: number
  isActive: boolean
  requiresLocation?: boolean
  createdAt: Date
  updatedAt: Date
}

const ServiceSchema = new Schema<IService>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true },
    category: { type: String, required: true },
    description: { type: String },
    estimatedDuration: { type: Number, required: true, default: 60 },
    defaultPrice: { type: Number, required: true, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
    requiresLocation: { type: Boolean, default: true },
  },
  { timestamps: true }
)

ServiceSchema.index({ tenantId: 1, name: 1 })

export default mongoose.models.Service || mongoose.model<IService>("Service", ServiceSchema)