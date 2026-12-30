// WARNING: deletes ALL service facts and all appointment/fact-tagged ledger entries, so it must run before any new-code facts exist.
// One-off migration: deletes every appointment and service fact and removes the
// ledger entries they generated, keeping all master data and the financial
// accounts themselves.
// Run: npm run zero-service-facts            (dry run, no writes)
//
// To write, ALL of these are required:
//   --confirm
//   ZERO_FACTS_CONFIRM=<database name printed by the dry run>
//   --i-know-this-is-production   (only when NODE_ENV=production)
// Take a backup first (mongodump or an Atlas snapshot). Run it while the app is
// idle: an account whose balance changes mid-run is skipped and aborts the run
// before any appointment or fact is deleted. The script is idempotent.
import { pathToFileURL } from "node:url"
import mongoose from "mongoose"
import { connectDB } from "../src/lib/db.ts"
import {
  REMOVABLE_REFERENCE_TYPES,
  isRemovableTransaction,
  roundToCents,
  removedBalanceContribution,
  type BalanceTransaction,
} from "../src/lib/service-fact/ledger-balance.ts"
import {
  buildPlanSummary,
  findResidualBalanceWarnings,
  describeConnection,
  evaluateGuards,
  parseArgs,
  type AccountPlan,
} from "./zero-service-facts-plan.ts"

interface LedgerTransaction extends BalanceTransaction {
  _id: mongoose.Types.ObjectId
  referenceType?: string
}

interface AccountDoc {
  _id: mongoose.Types.ObjectId
  type: string
  balance: number
  updatedAt: Date
  transactions?: LedgerTransaction[]
}


export async function zeroServiceFacts() {
  const dbName = process.env.MONGODB_DB || "workplanner"
  const args = parseArgs(process.argv.slice(2))

  console.log(`Target: ${describeConnection(process.env.MONGODB_URI ?? "", dbName)}`)

  const guards = evaluateGuards({ args, env: process.env, dbName })
  if (guards.mode === "refuse") {
    for (const reason of guards.reasons) console.error(`Refused: ${reason}`)
    process.exitCode = 1
    return
  }

  await connectDB()
  const db = mongoose.connection
  if (db.db?.databaseName !== dbName) {
    console.error(`Aborted: connected database "${db.db?.databaseName}" does not match the confirmed "${dbName}"`)
    process.exitCode = 1
    await mongoose.disconnect()
    return
  }
  const appointments = db.collection("appointments")
  const serviceFacts = db.collection("servicefacts")
  const accounts = db.collection<AccountDoc>("financialaccounts")

  const removable = { $in: [...REMOVABLE_REFERENCE_TYPES] }
  const plans: AccountPlan[] = []
  const targets = await accounts
    .find({ "transactions.referenceType": removable }, { projection: { type: 1, balance: 1, updatedAt: 1, "transactions._id": 1, "transactions.type": 1, "transactions.amount": 1, "transactions.amountPaid": 1, "transactions.referenceType": 1 } })
    .toArray()

  for (const account of targets) {
    const removed = (account.transactions ?? []).filter(isRemovableTransaction)
    const delta = removedBalanceContribution(removed)
    const balanceBefore = account.balance ?? 0
    plans.push({
      id: account._id.toString(),
      type: account.type,
      removedTransactions: removed.length,
      remainingTransactions: (account.transactions ?? []).length - removed.length,
      delta,
      balanceBefore,
      balanceAfter: roundToCents(balanceBefore - delta),
    })
  }

  const counts = {
    appointments: await appointments.countDocuments({}),
    serviceFacts: await serviceFacts.countDocuments({}),
  }
  console.log(buildPlanSummary({ ...counts, accounts: plans }))
  for (const warning of findResidualBalanceWarnings(plans)) console.warn(warning)

  if (guards.mode === "dry-run") {
    console.log("\nDry run: nothing was written. Re-run with --confirm to apply.")
    await mongoose.disconnect()
    return
  }

  let skipped = 0
  let accountsUpdated = 0
  let entriesRemoved = 0
  for (const [index, account] of targets.entries()) {
    const plan = plans[index]!
    const removedIds = (account.transactions ?? []).filter(isRemovableTransaction).map((t) => t._id)
    const result = await accounts.updateOne(
      { _id: account._id, balance: account.balance, updatedAt: account.updatedAt },
      {
        $pull: { transactions: { _id: { $in: removedIds } } },
        $set: { balance: plan.balanceAfter },
      }
    )
    if (result.matchedCount === 1) {
      accountsUpdated += 1
      entriesRemoved += plan.removedTransactions
    } else {
      skipped += 1
      console.error(`Skipped account ${plan.id}: its balance changed during the run`)
    }
  }

  if (skipped > 0) {
    console.error(`Aborted before deleting appointments and service facts: ${skipped} account(s) skipped. Re-run to finish.`)
    process.exitCode = 1
    await mongoose.disconnect()
    return
  }

  const deletedAppointments = await appointments.deleteMany({})
  const deletedFacts = await serviceFacts.deleteMany({})

  console.log(
    `\nMigration summary (${new Date().toISOString()}, database ${dbName}):\n` +
      `  appointments: ${counts.appointments} -> ${counts.appointments - deletedAppointments.deletedCount}\n` +
      `  service facts: ${counts.serviceFacts} -> ${counts.serviceFacts - deletedFacts.deletedCount}\n` +
      `  accounts updated: ${accountsUpdated}, ledger entries removed: ${entriesRemoved}\n` +
      `  remaining removable entries: ${await accounts.countDocuments({ "transactions.referenceType": removable })}`
  )

  await mongoose.disconnect()
}

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href

if (invokedDirectly) {
  zeroServiceFacts().catch((error) => {
    console.error("Zero service facts failed:", error)
    process.exit(1)
  })
}
