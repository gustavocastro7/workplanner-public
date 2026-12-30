import { MongoClient } from "mongodb"
import { ensureMongoSrvResolvable } from "@/lib/dns-fallback"

const uri = process.env.MONGODB_URI
const dbName = process.env.MONGODB_DB

let cachedClient: MongoClient | null = null

function getClient(): MongoClient | null {
  if (!uri || !dbName) {
    return null
  }

  if (!cachedClient) {
    cachedClient = new MongoClient(uri)
  }

  return cachedClient
}

export async function getDatabase() {
  const client = getClient()
  if (!client) {
    throw new Error("MONGODB_URI or MONGODB_DB environment variable is not defined")
  }

  await ensureMongoSrvResolvable(uri)
  const db = client.db(dbName)
  await db.command({ ping: 1 })
  return db
}

export async function pingDatabase(): Promise<"connected" | "disconnected"> {
  try {
    const client = getClient()
    if (!client) {
      return "disconnected"
    }

    await ensureMongoSrvResolvable(uri)
    await client.db(dbName).command({ ping: 1 })
    return "connected"
  } catch {
    return "disconnected"
  }
}
