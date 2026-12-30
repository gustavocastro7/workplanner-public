import mongoose, { Document, Schema } from "mongoose"

export interface ILocation extends Document {
  tenantId: mongoose.Types.ObjectId
  clientId: mongoose.Types.ObjectId
  // FR-025: optional link to the User (role "owner") who may view this
  // location's history/upcoming services. Set via the admin location form.
  ownerUserId?: mongoose.Types.ObjectId
  name: string
  // Optional: a location created for a Service with requiresLocation: false
  // may stand for a place the admin can't fully address up front.
  address?: string
  city?: string
  state?: string
  zip?: string
  coordinates?: {
    lat: number
    lng: number
  }
  contactName?: string
  contactPhone?: string
  notes?: string
  createdAt: Date
  updatedAt: Date
}

const LocationSchema = new Schema<ILocation>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: "Client", required: true, index: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    name: { type: String, required: true },
    address: { type: String },
    city: { type: String },
    state: { type: String },
    zip: { type: String },
    coordinates: {
      lat: { type: Number },
      lng: { type: Number },
    },
    contactName: { type: String },
    contactPhone: { type: String },
    notes: { type: String },
  },
  { timestamps: true }
)

LocationSchema.index({ tenantId: 1, clientId: 1 })

export default mongoose.models.Location || mongoose.model<ILocation>("Location", LocationSchema)