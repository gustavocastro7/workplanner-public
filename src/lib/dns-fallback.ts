import dns from "node:dns"

// Some home routers and corporate resolvers answer DNS queries for A records
// but refuse the same query from Node's c-ares resolver, which surfaces as
// `querySrv ECONNREFUSED` before MongoDB is ever contacted. Node's resolver is
// independent from the system one, so the app can be "online" and still fail
// to resolve the Atlas SRV record.
//
// The seed scripts already work around this (scripts/seed-dns-fallback.mjs);
// the Next.js server needs the same fallback, otherwise every DB-backed API
// fails with a connection error while `nslookup` looks fine.
const PUBLIC_DNS = ["8.8.8.8", "1.1.1.1"]

let resolved = false
let inFlight: Promise<void> | null = null

async function resolveWithSystemDns(uri: string): Promise<void> {
  const host = new URL(uri).hostname
  await dns.promises.resolveSrv(`_mongodb._tcp.${host}`)
}

async function resolveWithPublicDns(uri: string): Promise<void> {
  const previous = dns.getServers()
  dns.setServers(PUBLIC_DNS)
  try {
    await resolveWithSystemDns(uri)
  } catch (error) {
    // Leave the resolver as it was; the real connection error should name the
    // original cause instead of a DNS redirect we introduced.
    dns.setServers(previous)
    throw error
  }
}

/**
 * Makes sure the server resolver can answer MongoDB SRV queries. No-op for
 * non-SRV URIs (localhost, docker-compose, direct host lists).
 */
export async function ensureMongoSrvResolvable(uri: string | undefined): Promise<void> {
  if (resolved || !uri || !uri.startsWith("mongodb+srv://")) {
    return
  }

  if (!inFlight) {
    inFlight = (async () => {
      try {
        await resolveWithSystemDns(uri)
      } catch {
        await resolveWithPublicDns(uri)
      }
      resolved = true
    })().finally(() => {
      inFlight = null
    })
  }

  await inFlight
}
