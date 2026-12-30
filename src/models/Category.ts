import mongoose, { Document, Schema } from "mongoose"

export interface ICategory extends Document {
  tenantId: mongoose.Types.ObjectId
  name: string
  createdAt: Date
  updatedAt: Date
}

const CategorySchema = new Schema<ICategory>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true },
  },
  { timestamps: true }
)

CategorySchema.index({ tenantId: 1, name: 1 }, { unique: true })

export default mongoose.models.Category || mongoose.model<ICategory>("Category", CategorySchema)
