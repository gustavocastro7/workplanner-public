import mongoose, { Document, Schema } from "mongoose"
import bcrypt from "bcryptjs"

export type UserRole = "superadmin" | "admin" | "provider" | "owner"
export type TenantRole = Exclude<UserRole, "superadmin">
export type MembershipStatus = "invited" | "active" | "suspended"
export type ThemePreference = "pastel" | "blue" | "carbon"

export interface ITenantRef {
  // Absent for the superadmin role, which is platform-wide rather than scoped
  // to a company — see withSuperAdmin, which does not resolve a tenant at all.
  // Every other role must carry one.
  tenantId?: mongoose.Types.ObjectId
  role: UserRole
  // Optional only so legacy documents type-check; reads normalize missing to active.
  status?: MembershipStatus
  invitedAt?: Date
  invitedBy?: mongoose.Types.ObjectId
  joinedAt?: Date
  inviteTokenHash?: string
  inviteExpiresAt?: Date
  id?: string
}

export interface IUser extends Document {
  name: string
  email: string
  password?: string
  phone?: string
  image?: string
  isActive: boolean
  tenants: ITenantRef[]
  activeTenant?: mongoose.Types.ObjectId
  themePreference: ThemePreference
  lastLoginAt?: Date
  // FR-023 password recovery: the raw token is emailed to the user and never
  // stored; only its SHA-256 hash is kept, so a DB leak alone can't be used
  // to reset accounts.
  resetPasswordTokenHash?: string
  resetPasswordExpires?: Date
  createdAt: Date
  updatedAt: Date
  comparePassword(candidatePassword: string): Promise<boolean>
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, select: false },
    phone: { type: String },
    image: { type: String },
    isActive: { type: Boolean, default: true },
    tenants: [
      {
        tenantId: {
          type: Schema.Types.ObjectId,
          ref: "Tenant",
          // Required for every role except superadmin, which is not scoped to
          // a company.
          required: function (this: ITenantRef) {
            return this.role !== "superadmin"
          },
        },
        role: { type: String, enum: ["superadmin", "admin", "provider", "owner"], required: true },
        status: { type: String, enum: ["invited", "active", "suspended"], default: "active" },
        invitedAt: { type: Date },
        invitedBy: { type: Schema.Types.ObjectId, ref: "User" },
        joinedAt: { type: Date },
        inviteTokenHash: { type: String, select: false },
        inviteExpiresAt: { type: Date },
      },
    ],
    activeTenant: { type: Schema.Types.ObjectId, ref: "Tenant" },
    themePreference: { type: String, enum: ["pastel", "blue", "carbon"], default: "pastel" },
    lastLoginAt: { type: Date },
    resetPasswordTokenHash: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
  },
  { timestamps: true }
)

UserSchema.index({ "tenants.tenantId": 1 })
UserSchema.index({ "tenants.tenantId": 1, "tenants.status": 1 })
UserSchema.index({ "tenants.inviteTokenHash": 1 }, { sparse: true })

UserSchema.pre("save", async function () {
  if (!this.isModified("password") || !this.password) return
  this.password = await bcrypt.hash(this.password, 12)
})

UserSchema.methods.comparePassword = async function (candidatePassword: string): Promise<boolean> {
  if (!this.password) return false
  return bcrypt.compare(candidatePassword, this.password)
}

export default mongoose.models.User || mongoose.model<IUser>("User", UserSchema)