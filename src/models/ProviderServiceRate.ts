import mongoose, { Document, Schema } from "mongoose"

export interface IProviderServiceRate extends Document {
  tenantId: mongoose.Types.ObjectId
  providerId: mongoose.Types.ObjectId
  serviceId: mongoose.Types.ObjectId
  rate: number
  createdAt: Date
  updatedAt: Date
}

const ProviderServiceRateSchema = new Schema<IProviderServiceRate>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    providerId: { type: Schema.Types.ObjectId, ref: "Provider", required: true, index: true },
    serviceId: { type: Schema.Types.ObjectId, ref: "Service", required: true, index: true },
    rate: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
)

ProviderServiceRateSchema.index({ tenantId: 1, providerId: 1, serviceId: 1 }, { unique: true })

export default mongoose.models.ProviderServiceRate ||
  mongoose.model<IProviderServiceRate>("ProviderServiceRate", ProviderServiceRateSchema)