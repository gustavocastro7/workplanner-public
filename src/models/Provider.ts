import mongoose, { Document, Schema, Types } from "mongoose"

export interface IProvider extends Document {
  tenantId: Types.ObjectId
  userId?: Types.ObjectId
  name: string
  document?: string
  email?: string
  phone?: string
  pixKey?: string
  bank?: string
  agency?: string
  account?: string
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}

const ProviderSchema = new Schema<IProvider>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true, sparse: true },
    name: { type: String, required: true, trim: true },
    document: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    pixKey: { type: String, trim: true },
    bank: { type: String, trim: true },
    agency: { type: String, trim: true },
    account: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
)

ProviderSchema.index({ tenantId: 1, name: 1 })
ProviderSchema.index({ tenantId: 1, email: 1 })

export const Provider = mongoose.models.Provider || mongoose.model<IProvider>("Provider", ProviderSchema)