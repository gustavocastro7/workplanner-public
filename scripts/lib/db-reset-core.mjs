export const LOCAL_URI = "mongodb://127.0.0.1:4201/workplanner"
export const LOCAL_DB = "workplanner"
const LOCAL_BETA_PASSWORD = "local-beta-123"
const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"])

export function parseArgs(argv) {
  const out = { target: null, yes: false, atlasConfirmed: false }
  for (const arg of argv) {
    if (arg.startsWith("--target=")) out.target = arg.slice("--target=".length)
    else if (arg === "--yes") out.yes = true
    else if (arg === "--atlas-confirmed") out.atlasConfirmed = true
    else throw new Error(`Unknown argument: ${arg}`)
  }
  return out
}

export function hostsOf(uri) {
  const match = /^mongodb(?:\+srv)?:\/\/(?:[^@/]*@)?([^/?]+)/.exec(String(uri))
  if (!match) return []
  return match[1].split(",").map((host) => host.replace(/:\d+$/, ""))
}

export function resolveTarget(target, env) {
  if (target === "local") {
    return { target, uri: LOCAL_URI, dbName: LOCAL_DB, host: "127.0.0.1:4201" }
  }
  if (target === "atlas") {
    const uri = env.MONGODB_URI
    if (!uri) throw new Error("MONGODB_URI is not set (required for --target=atlas)")
    const hosts = hostsOf(uri)
    if (hosts.length === 0) throw new Error("MONGODB_URI is not a valid MongoDB URI")
    if (hosts.some((host) => LOOPBACK.has(host))) {
      throw new Error("MONGODB_URI points to a local host; use --target=local")
    }
    return { target, uri, dbName: env.MONGODB_DB || "workplanner", host: hosts.join(",") }
  }
  throw new Error(`Missing or unknown --target "${target ?? ""}" (use local or atlas)`)
}

export function preflight(resolved, env) {
  const errors = []
  const overrides = {}
  if (!env.BETA_USER_PASSWORD) {
    if (resolved.target === "local") {
      overrides.BETA_USER_PASSWORD = LOCAL_BETA_PASSWORD
    } else {
      errors.push(
        "BETA_USER_PASSWORD is not set; the seed refuses to run without it and the reset would leave the database half-seeded",
      )
    }
  }
  return { errors, overrides }
}

export function checkConfirmation({ target, dbName, typed, yes, atlasConfirmed }) {
  if (target === "atlas" && !atlasConfirmed) {
    return { ok: false, reason: "--atlas-confirmed is required for --target=atlas" }
  }
  if (target === "local" && yes) return { ok: true }
  if (typed === dbName) return { ok: true }
  return { ok: false, reason: "the typed name does not match the database name" }
}

export function backupDirName(target, now) {
  return `${target}-${now.toISOString().replace(/[:.]/g, "-")}`
}

export function summarize(resolved, counts) {
  const lines = Object.entries(counts).map(([name, count]) => `    ${name}: ${count}`)
  return [
    `Target:   ${resolved.target}`,
    `Host:     ${resolved.host}`,
    `Database: ${resolved.dbName}`,
    "Documents per collection:",
    ...(lines.length ? lines : ["    (empty database)"]),
  ].join("\n")
}
