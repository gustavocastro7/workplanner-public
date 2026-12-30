import mongoose, { Document, Schema } from "mongoose"

export type ServiceFactStatus =
  | "scheduled"
  | "confirmed"
  | "in_execution"
  | "executed"
  | "canceled"
  | "rescheduled"

export type ServiceFactPaymentStatus = "not_executed" | "open" | "partial" | "paid"

export interface IServiceFactItem {
  _id?: mongoose.Types.ObjectId
  serviceId?: mongoose.Types.ObjectId
  serviceSnapshot: {
    name: string
    category: string
    estimatedDuration?: number
  }
  quantity: number
  unitPrice: number
  discount?: number
  total: number
  providerPayment: number
  notes?: string
}

export interface IServiceFactExpense {
  _id?: mongoose.Types.ObjectId
  description: string
  amount: number
  serviceItemId?: mongoose.Types.ObjectId
  category?: string
  createdAt: Date
  createdBy?: mongoose.Types.ObjectId
}

export interface IServiceFactCredit {
  _id?: mongoose.Types.ObjectId
  description: string
  amount: number
  createdAt: Date
  createdBy?: mongoose.Types.ObjectId
}

export interface IServiceFact extends Document {
  tenantId: mongoose.Types.ObjectId
  clientId?: mongoose.Types.ObjectId
  clientSnapshot: { _id: mongoose.Types.ObjectId; name: string; email?: string; phone?: string }
  locationId?: mongoose.Types.ObjectId
  locationSnapshot?: { _id: mongoose.Types.ObjectId; name: string; address?: string; city?: string; state?: string }
  locationNote?: string
  date: Date
  startTime: string
  endTime: string
  providerId?: mongoose.Types.ObjectId
  providerSnapshot?: { _id: mongoose.Types.ObjectId; name: string }
  status: ServiceFactStatus
  paymentStatus: ServiceFactPaymentStatus
  items: IServiceFactItem[]
  expenses: IServiceFactExpense[]
  credits: IServiceFactCredit[]
  subtotal: number
  discountTotal: number
  expensesTotal: number
  creditsTotal: number
  totalToCharge: number
  totalProviderPayment: number
  profit: number
  notes?: string
  executionNotes?: string
  executedAt?: Date
  checkedInAt?: Date
  checkedInLocation?: { lat: number; lng: number; accuracy: number }
  photos?: Array<{
    url: string
    thumbUrl: string
    caption?: string
    uploadedAt: Date
    uploadedBy: mongoose.Types.ObjectId
  }>
  signature?: { data: string; signedAt: Date; signedBy?: string; clientName?: string }
  recurrenceId?: mongoose.Types.ObjectId
  recurrence?: { frequency: "weekly" | "monthly"; interval: number; until?: Date }
  createdBy?: mongoose.Types.ObjectId
  createdAt: Date
  updatedAt: Date
}

const ServiceFactSchema = new Schema<IServiceFact>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    clientId: { type: Schema.Types.ObjectId, ref: "Client" },
    clientSnapshot: {
      type: {
        _id: { type: Schema.Types.ObjectId, required: true },
        name: { type: String, required: true },
        email: { type: String },
        phone: { type: String },
      },
      required: true,
      _id: false,
    },
    locationId: { type: Schema.Types.ObjectId, ref: "Location" },
    locationSnapshot: {
      type: {
        _id: { type: Schema.Types.ObjectId, required: true },
        name: { type: String, required: true },
        address: { type: String },
        city: { type: String },
        state: { type: String },
      },
      required: false,
      _id: false,
    },
    locationNote: { type: String },
    date: { type: Date, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    providerId: { type: Schema.Types.ObjectId, ref: "Provider" },
    providerSnapshot: {
      type: { _id: { type: Schema.Types.ObjectId, required: true }, name: { type: String, required: true } },
      required: false,
      _id: false,
    },
    status: {
      type: String,
      enum: ["scheduled", "confirmed", "in_execution", "executed", "canceled", "rescheduled"],
      default: "scheduled",
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["not_executed", "open", "partial", "paid"],
      default: "not_executed",
      required: true,
    },
    items: {
      type: [
        {
          serviceId: { type: Schema.Types.ObjectId, ref: "Service" },
          serviceSnapshot: {
            type: { name: { type: String, required: true }, category: { type: String, required: true }, estimatedDuration: Number },
            required: true,
            _id: false,
          },
          quantity: { type: Number, required: true, min: 1, default: 1 },
          unitPrice: { type: Number, required: true, min: 0 },
          discount: { type: Number, min: 0 },
          total: { type: Number, required: true, min: 0 },
          providerPayment: { type: Number, required: true, min: 0 },
          notes: { type: String },
        },
      ],
      default: [],
    },
    expenses: {
      type: [
        {
          description: { type: String, required: true },
          amount: { type: Number, required: true, min: 0 },
          serviceItemId: { type: Schema.Types.ObjectId },
          category: { type: String },
          createdAt: { type: Date, required: true },
          createdBy: { type: Schema.Types.ObjectId, ref: "User" },
        },
      ],
      default: [],
    },
    credits: {
      type: [
        {
          description: { type: String, required: true },
          amount: { type: Number, required: true, min: 0 },
          createdAt: { type: Date, required: true },
          createdBy: { type: Schema.Types.ObjectId, ref: "User" },
        },
      ],
      default: [],
    },
    subtotal: { type: Number, required: true, default: 0 },
    discountTotal: { type: Number, required: true, default: 0 },
    expensesTotal: { type: Number, required: true, default: 0 },
    creditsTotal: { type: Number, required: true, default: 0 },
    totalToCharge: { type: Number, required: true, default: 0 },
    totalProviderPayment: { type: Number, required: true, default: 0 },
    profit: { type: Number, required: true, default: 0 },
    notes: { type: String },
    executionNotes: { type: String },
    executedAt: { type: Date },
    checkedInAt: { type: Date },
    checkedInLocation: {
      type: { lat: { type: Number, required: true }, lng: { type: Number, required: true }, accuracy: { type: Number, required: true } },
      required: false,
      _id: false,
    },
    photos: [
      {
        url: { type: String, required: true },
        thumbUrl: { type: String, required: true },
        caption: { type: String },
        uploadedAt: { type: Date, required: true },
        uploadedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
        _id: false,
      },
    ],
    signature: {
      type: {
        data: { type: String, required: true },
        signedAt: { type: Date, required: true },
        signedBy: { type: String },
        clientName: { type: String },
      },
      required: false,
      _id: false,
    },
    recurrenceId: { type: Schema.Types.ObjectId, index: true },
    recurrence: {
      type: {
        frequency: { type: String, enum: ["weekly", "monthly"], required: true },
        interval: { type: Number, required: true, min: 1 },
        until: { type: Date },
      },
      required: false,
      _id: false,
    },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
)

ServiceFactSchema.index({ tenantId: 1, date: 1 })
ServiceFactSchema.index({ tenantId: 1, providerId: 1, date: 1 })
ServiceFactSchema.index({ tenantId: 1, status: 1 })
ServiceFactSchema.index({ tenantId: 1, paymentStatus: 1 })
ServiceFactSchema.index({ tenantId: 1, date: 1, status: 1 })
ServiceFactSchema.index({ tenantId: 1, recurrenceId: 1, date: 1 })
ServiceFactSchema.index({ tenantId: 1, "clientSnapshot._id": 1, date: 1 })

export default mongoose.models.ServiceFact || mongoose.model<IServiceFact>("ServiceFact", ServiceFactSchema)
