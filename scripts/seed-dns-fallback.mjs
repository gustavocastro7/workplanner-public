import dns from "node:dns"
import { existsSync } from "node:fs"
import { resolve } from "node:path"

const PUBLIC_DNS = ["8.8.8.8", "1.1.1.1"]

if (!process.env.MONGODB_URI && existsSync(resolve(process.cwd(), ".env"))) {
  try {
    process.loadEnvFile()
  } catch {
    // A missing or unreadable .env is not this module's problem; the seed
    // reports the real failure with far more context.
  }
}

const uri = process.env.MONGODB_URI
if (uri && uri.startsWith("mongodb+srv://")) {
  const record = `_mongodb._tcp.${new URL(uri).hostname}`

  try {
    await dns.promises.resolveSrv(record)
  } catch {
    // Some routers and corporate resolvers answer SRV queries for the system
    // resolver but refuse the same query from Node's c-ares resolver, which
    // surfaces as querySrv ECONNREFUSED before any credential is tried. Retry
    // against public resolvers; if that fails too, leave the system resolver
    // alone so the connection error names the real cause.
    dns.setServers(PUBLIC_DNS)
    try {
      await dns.promises.resolveSrv(record)
    } catch {
      dns.setServers([])
    }
  }
}
