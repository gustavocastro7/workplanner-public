import readline from "node:readline/promises"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { register } from "node:module"
import { fileURLToPath, pathToFileURL } from "node:url"
import mongoose from "mongoose"
import {
  parseArgs,
  resolveTarget,
  preflight,
  checkConfirmation,
  backupDirName,
  summarize,
} from "./lib/db-reset-core.mjs"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

function abort(message) {
  console.error(`db:reset aborted: ${message}`)
  process.exit(1)
}

async function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  try {
    return (await rl.question(question)).trim()
  } finally {
    rl.close()
  }
}

async function backupCollections(db, dir, names) {
  const { EJSON } = mongoose.mongo.BSON
  await mkdir(dir, { recursive: true })
  for (const name of names) {
    const docs = await db.collection(name).find({}).toArray()
    await writeFile(path.join(dir, `${name}.json`), EJSON.stringify(docs, { relaxed: false }, 2), "utf8")
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const resolved = resolveTarget(args.target, process.env)
  const pre = preflight(resolved, process.env)
  if (pre.errors.length) abort(pre.errors.join("\n"))
  Object.assign(process.env, pre.overrides)
  process.env.MONGODB_URI = resolved.uri
  process.env.MONGODB_DB = resolved.dbName
  register("./lib/alias-hooks.mjs", pathToFileURL(import.meta.filename))
  const { seed } = await import("./seed.ts")

  await mongoose.connect(resolved.uri, { dbName: resolved.dbName, serverSelectionTimeoutMS: 10_000 })
  const db = mongoose.connection.db
  await db.command({ ping: 1 })

  const collections = (await db.listCollections().toArray()).map((c) => c.name)
  const counts = {}
  for (const name of collections) counts[name] = await db.collection(name).countDocuments()

  console.log(`\n${summarize(resolved, counts)}\n`)
  console.log("This DROPS the whole database (all tenants and users, including the beta user) and re-runs the seed.")

  let typed = ""
  if (!(resolved.target === "local" && args.yes)) {
    typed = await ask(`Type the database name (${resolved.dbName}) to confirm: `)
  }
  const confirmation = checkConfirmation({ ...resolved, typed, yes: args.yes, atlasConfirmed: args.atlasConfirmed })
  if (!confirmation.ok) abort(confirmation.reason)

  const backupDir = path.join(repoRoot, "backups", backupDirName(resolved.target, new Date()))
  try {
    await backupCollections(db, backupDir, collections)
  } catch (error) {
    abort(`backup failed, nothing was dropped (${error instanceof Error ? error.message : "unknown error"})`)
  }
  console.log(`Backup written to ${path.relative(repoRoot, backupDir)} (${collections.length} collections)`)

  await db.dropDatabase()
  await mongoose.disconnect()
  console.log("Database dropped. Running seed...\n")

  await seed()

  console.log(`\nReset complete. To restore, import the JSON files from ${path.relative(repoRoot, backupDir)} (EJSON).`)
}

main().catch((error) => {
  console.error("db:reset failed:", error instanceof Error ? error.message : error)
  process.exit(1)
})
