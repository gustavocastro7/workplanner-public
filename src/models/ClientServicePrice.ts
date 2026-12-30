import mongoose, { Document, Schema } from "mongoose"

export interface IClientServicePrice extends Document {
  tenantId: mongoose.Types.ObjectId
  clientId: mongoose.Types.ObjectId
  serviceId: mongoose.Types.ObjectId
  price: number
  createdAt: Date
  updatedAt: Date
}

const ClientServicePriceSchema = new Schema<IClientServicePrice>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: "Client", required: true, index: true },
    serviceId: { type: Schema.Types.ObjectId, ref: "Service", required: true, index: true },
    price: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
)

ClientServicePriceSchema.index({ tenantId: 1, clientId: 1, serviceId: 1 }, { unique: true })

export default mongoose.models.ClientServicePrice ||
  mongoose.model<IClientServicePrice>("ClientServicePrice", ClientServicePriceSchema)