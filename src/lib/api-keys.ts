import crypto from "crypto"
import { connectDB } from "@/lib/db"
import ApiKey from "@/models/ApiKey"

const KEY_PREFIX = "sf_live"
const RANDOM_BYTES = 32

function generateRawKey(tenantId: string): { fullKey: string; prefix: string } {
  const random = crypto.randomBytes(RANDOM_BYTES).toString("hex")
  const shortTenant = tenantId.slice(-8)
  const prefix = `${KEY_PREFIX}_${shortTenant}`
  const fullKey = `${prefix}_${random}`
  return { fullKey, prefix }
}

function hashKey(key: string): string {
  return crypto.createHash("sha256").update(key).digest("hex")
}

function verifyKey(key: string, hashedKey: string): boolean {
  const hash = crypto.createHash("sha256").update(key).digest("hex")
  try {
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(hashedKey, "hex"))
  } catch {
    return false
  }
}

export async function createApiKey(
  tenantId: string,
  label: string,
  expiresAt?: Date
): Promise<{ key: string; prefix: string; label: string; expiresAt?: Date }> {
  await connectDB()

  const { fullKey, prefix } = generateRawKey(tenantId)
  const hashed = hashKey(fullKey)

  await ApiKey.create({
    tenantId,
    prefix,
    hashedKey: hashed,
    label,
    expiresAt,
  })

  return { key: fullKey, prefix, label, ...(expiresAt ? { expiresAt } : {}) }
}

export async function validateApiKey(
  fullKey: string
): Promise<{ tenantId: string; apiKeyId: string; prefix: string }> {
  await connectDB()

  const parts = fullKey.split("_")
  if (parts.length < 4 || parts[0] !== "sf" || parts[1] !== "live") {
    throw new Error("Invalid API key format")
  }

  const prefix = `${parts[0]}_${parts[1]}_${parts[2]}`

  const apiKey = await ApiKey.findOne({ prefix })

  if (!apiKey) {
    throw new Error("Invalid API key")
  }

  if (!verifyKey(fullKey, apiKey.hashedKey)) {
    throw new Error("Invalid API key")
  }

  if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
    throw new Error("API key expired")
  }

  void recordUsage(prefix)

  return {
    tenantId: apiKey.tenantId.toString(),
    apiKeyId: apiKey._id.toString(),
    prefix,
  }
}

export async function listApiKeys(
  tenantId: string
): Promise<
  Array<{
    _id: string
    prefix: string
    label: string
    lastUsedAt?: Date
    expiresAt?: Date
    createdAt: Date
  }>
> {
  await connectDB()

  const keys = await ApiKey.find({ tenantId })
    .select("prefix label lastUsedAt expiresAt createdAt")
    .sort({ createdAt: -1 })
    .lean()

  return keys.map((k) => ({
    _id: (k._id as string).toString(),
    prefix: k.prefix,
    label: k.label,
    lastUsedAt: k.lastUsedAt,
    expiresAt: k.expiresAt,
    createdAt: k.createdAt,
  }))
}

export async function revokeApiKey(tenantId: string, apiKeyId: string): Promise<boolean> {
  await connectDB()

  const result = await ApiKey.deleteOne({ _id: apiKeyId, tenantId })
  return result.deletedCount > 0
}

export async function recordUsage(prefix: string): Promise<void> {
  try {
    await ApiKey.updateOne({ prefix }, { lastUsedAt: new Date() })
  } catch {
    // Non-blocking — never fail the main operation
  }
}
