// Bootstrap: creates the platform's master admin and the public demo sandbox.
// Run: npm run seed
//
// This script is safe to run against production. It never invents a password
// for the master account, never overwrites an existing one, and only ever
// deletes data belonging to the demo tenant.
import { randomBytes } from "node:crypto"
import { pathToFileURL } from "node:url"
import mongoose from "mongoose"
import { connectDB } from "../src/lib/db.ts"
import User from "../src/models/User.ts"
import Tenant from "../src/models/Tenant.ts"
import Subscription from "../src/models/Subscription.ts"
import {
  DEMO_USER_EMAIL,
  DEMO_USER_PASSWORD,
  ensureDemoTenant,
} from "../src/lib/demo.ts"

const MASTER_EMAIL = "user@example.com"

export const BETA_USER_EMAIL = "beta@example.com"
export const BETA_TENANT_SLUG = "beta-teste"
const BETA_TENANT_NAME = "Empresa Beta"
const BETA_USER_NAME = "Beta User"
const BETA_TRIAL_DAYS = 365

export async function seedMasterAdmin() {
  const existing = await User.findOne({ email: MASTER_EMAIL }).select("+password")

  if (existing) {
    // Never reset a real account's password. The previous version of this
    // script did, which meant running it against production silently replaced
    // the owner's credentials with one published in this repository.
    let changed = false
    if (!existing.tenants.some((t: { role: string }) => t.role === "superadmin")) {
      existing.tenants.push({ role: "superadmin" })
      changed = true
    }
    if (!existing.isActive) {
      existing.isActive = true
      changed = true
    }
    if (changed) await existing.save()

    console.log(`Master admin already exists: ${MASTER_EMAIL} (password untouched)`)
    return
  }

  // Prefer an operator-supplied password; otherwise mint a strong one and show
  // it exactly once. Either way nothing predictable is ever written.
  const fromEnv = process.env.MASTER_ADMIN_PASSWORD
  const password = fromEnv || randomBytes(18).toString("base64url")

  await new User({
    name: "Project Author",
    email: MASTER_EMAIL,
    password,
    isActive: true,
    tenants: [{ role: "superadmin" }],
  }).save()

  console.log(`\nCreated master admin: ${MASTER_EMAIL}`)
  if (fromEnv) {
    console.log("  password: (from MASTER_ADMIN_PASSWORD)")
  } else {
    console.log(`  password: ${password}`)
    console.log("  ^ shown once — store it now, then change it in the app.")
  }
}

export async function seedBetaUser() {
  const password = process.env.BETA_USER_PASSWORD
  if (!password) {
    throw new Error(
      "BETA_USER_PASSWORD is not set. This script never invents a password for a real account. " +
        "Set it, run the seed, then remove it from the environment."
    )
  }

  let tenant = await Tenant.findOne({ slug: BETA_TENANT_SLUG })
  if (!tenant) {
    tenant = await Tenant.create({
      name: BETA_TENANT_NAME,
      slug: BETA_TENANT_SLUG,
      contactEmail: BETA_USER_EMAIL,
    })
    console.log(`Created beta tenant: ${BETA_TENANT_NAME} (${tenant._id})`)
  } else {
    console.log(`Beta tenant already exists: ${tenant.name} (${tenant._id})`)
  }

  const now = new Date()
  const periodEnd = new Date(now.getTime() + BETA_TRIAL_DAYS * 24 * 60 * 60 * 1000)
  await Subscription.findOneAndUpdate(
    { tenantId: tenant._id },
    {
      plan: "starter",
      status: "trial",
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      trialEndsAt: periodEnd,
    },
    { upsert: true, new: true }
  )

  const existing = await User.findOne({ email: BETA_USER_EMAIL }).select("+password")
  if (existing) {
    // Same rule as the master account: an existing password is never touched.
    let changed = false
    const alreadyAdmin = existing.tenants.some(
      (t: { tenantId?: unknown; role: string }) =>
        t.role === "admin" && t.tenantId?.toString() === tenant._id.toString()
    )
    if (!alreadyAdmin) {
      existing.tenants.push({ tenantId: tenant._id, role: "admin" })
      changed = true
    }
    if (!existing.activeTenant) {
      existing.activeTenant = tenant._id
      changed = true
    }
    if (!existing.isActive) {
      existing.isActive = true
      changed = true
    }
    if (changed) await existing.save()
    console.log(`Beta user already exists: ${BETA_USER_EMAIL} (password untouched)`)
    return
  }

  await User.create({
    name: BETA_USER_NAME,
    email: BETA_USER_EMAIL,
    password,
    isActive: true,
    tenants: [{ tenantId: tenant._id, role: "admin" }],
    activeTenant: tenant._id,
  })

  console.log(`\nCreated beta user: ${BETA_USER_EMAIL}`)
  console.log("  tenant:  " + BETA_TENANT_NAME + " (" + BETA_TENANT_SLUG + ")")
  console.log("  role:    admin")
  console.log("  password: (from BETA_USER_PASSWORD)")
}

export async function seed() {
  await connectDB()

  await seedMasterAdmin()
  await seedBetaUser()

  const tenant = await ensureDemoTenant()
  console.log(`\nDemo sandbox ready: ${tenant.name} (${tenant._id})`)
  console.log("  email:    " + DEMO_USER_EMAIL)
  console.log("  password: " + DEMO_USER_PASSWORD)
  console.log("  (resets to this state on every demo sign-in and sign-out)")

  await mongoose.disconnect()
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  seed().catch((error) => {
    console.error("Seed failed:", error)
    process.exit(1)
  })
}
