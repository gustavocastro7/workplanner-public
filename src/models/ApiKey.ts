import mongoose, { Document, Schema } from "mongoose"
import crypto from "crypto"

export interface IApiKey extends Document {
  tenantId: mongoose.Types.ObjectId
  prefix: string
  hashedKey: string
  label: string
  lastUsedAt?: Date
  expiresAt?: Date
  createdAt: Date
  updatedAt: Date
}

const ApiKeySchema = new Schema<IApiKey>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    prefix: { type: String, required: true },
    hashedKey: { type: String, required: true },
    label: { type: String, required: true },
    lastUsedAt: { type: Date },
    expiresAt: { type: Date },
  },
  { timestamps: true }
)

ApiKeySchema.index({ tenantId: 1, prefix: 1 }, { unique: true })
ApiKeySchema.index({ prefix: 1 }, { unique: true })

ApiKeySchema.statics.hashKey = function (key: string): string {
  return crypto.createHash("sha256").update(key).digest("hex")
}

ApiKeySchema.statics.verifyKey = function (key: string, hashedKey: string): boolean {
  const hash = crypto.createHash("sha256").update(key).digest("hex")
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(hashedKey))
}

export default mongoose.models.ApiKey || mongoose.model<IApiKey>("ApiKey", ApiKeySchema)
