import mongoose from "mongoose"
import { pathToFileURL } from "node:url"
import { connectDB } from "../src/lib/db.ts"
import User from "../src/models/User.ts"
import { normalizeUserMemberships } from "../src/lib/membership-migration.ts"

export async function migrateMembershipStatus({ dryRun }: { dryRun: boolean }) {
  // Scan every user: a document can have complete memberships but still carry
  // a stale activeTenant that only the normalizer can detect.
  const users = await User.find({}).select("tenants createdAt activeTenant")

  let changed = 0
  for (const user of users) {
    const result = normalizeUserMemberships(user)
    if (!result.changed) continue
    changed += 1
    if (dryRun) continue

    user.tenants = result.user.tenants as never
    user.activeTenant = result.user.activeTenant
      ? new mongoose.Types.ObjectId(String(result.user.activeTenant))
      : undefined
    await user.save()
  }

  return { users: users.length, changed }
}

const invokedDirectly = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  const dryRun = process.argv.includes("--dry-run")
  connectDB()
    .then(() => migrateMembershipStatus({ dryRun }))
    .then(({ users, changed }) => {
      console.log(`${dryRun ? "[dry-run] " : ""}${users} users scanned, ${changed} changed`)
    })
    .finally(() => mongoose.disconnect())
    .catch((error) => {
      console.error("Membership migration failed:", error)
      process.exit(1)
    })
}