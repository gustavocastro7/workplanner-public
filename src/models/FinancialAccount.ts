import mongoose, { Document, Schema } from "mongoose"

export type AccountType = "client" | "provider" | "company"

// FR-013/FR-014: each transaction carries its own Open/Paid/Overdue lifecycle,
// independent of the account's running balance.
export type TransactionStatus = "open" | "paid" | "overdue"

export interface IFinancialTransaction {
  type: "credit" | "debit"
  amount: number
  // FR-029 partial payments: running total settled so far. status becomes
  // "paid" only once amountPaid >= amount.
  amountPaid: number
  description: string
  referenceId?: mongoose.Types.ObjectId
  referenceType?: "appointment" | "service_fact" | "payment" | "adjustment"
  status: TransactionStatus
  dueDate?: Date
  paidAt?: Date
  createdAt: Date
}

export interface IFinancialAccount extends Document {
  tenantId: mongoose.Types.ObjectId
  ownerId: mongoose.Types.ObjectId
  type: AccountType
  balance: number
  transactions: IFinancialTransaction[]
  createdAt: Date
  updatedAt: Date
}

const FinancialTransactionSchema = new Schema<IFinancialTransaction>({
  type: { type: String, enum: ["credit", "debit"], required: true },
  amount: { type: Number, required: true },
  amountPaid: { type: Number, default: 0, min: 0 },
  description: { type: String, required: true },
  referenceId: { type: Schema.Types.ObjectId },
  referenceType: { type: String, enum: ["appointment", "service_fact", "payment", "adjustment"] },
  status: { type: String, enum: ["open", "paid", "overdue"], default: "open" },
  dueDate: { type: Date },
  paidAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
})

const FinancialAccountSchema = new Schema<IFinancialAccount>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, required: true, index: true },
    type: { type: String, enum: ["client", "provider", "company"], required: true },
    balance: { type: Number, default: 0 },
    transactions: [FinancialTransactionSchema],
  },
  { timestamps: true }
)

FinancialAccountSchema.index({ tenantId: 1, ownerId: 1, type: 1 }, { unique: true })

export default mongoose.models.FinancialAccount ||
  mongoose.model<IFinancialAccount>("FinancialAccount", FinancialAccountSchema)