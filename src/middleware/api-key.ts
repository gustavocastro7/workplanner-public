import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import type { HydratedDocument } from "mongoose"
import { connectDB } from "@/lib/db"
import { validateApiKey } from "@/lib/api-keys"
import { checkLimit } from "@/lib/rate-limit"
import Tenant, { type ITenant } from "@/models/Tenant"

export interface ApiKeyContext {
  tenantId: string
  apiKeyId: string
  prefix: string
}

export async function withApiKey(
  request: NextRequest,
  handler: (req: NextRequest, tenant: HydratedDocument<ITenant>, apiKeyCtx: ApiKeyContext) => Promise<NextResponse>
): Promise<NextResponse> {
  const authHeader = request.headers.get("authorization")
  const apiKeyHeader = request.headers.get("x-api-key")

  let rawKey: string | null = null

  if (authHeader?.startsWith("Bearer ")) {
    rawKey = authHeader.slice(7)
  } else if (apiKeyHeader) {
    rawKey = apiKeyHeader
  }

  if (!rawKey) {
    return NextResponse.json(
      { error: "Missing API key. Use Authorization: Bearer <key> or X-Api-Key: <key>" },
      { status: 401 }
    )
  }

  let apiKeyCtx: ApiKeyContext

  try {
    apiKeyCtx = await validateApiKey(rawKey)
  } catch {
    return NextResponse.json({ error: "Invalid API key" }, { status: 401 })
  }

  const rateResult = checkLimit(apiKeyCtx.prefix)

  if (!rateResult.allowed) {
    const res = NextResponse.json(
      { error: "Rate limit exceeded. Try again later." },
      { status: 429 }
    )
    res.headers.set("X-RateLimit-Limit", String(rateResult.limit))
    res.headers.set("X-RateLimit-Remaining", "0")
    res.headers.set("X-RateLimit-Reset", String(Math.ceil(rateResult.resetAt / 1000)))
    res.headers.set("Retry-After", String(Math.ceil((rateResult.resetAt - Date.now()) / 1000)))
    return res
  }

  await connectDB()

  const tenant = await Tenant.findById(apiKeyCtx.tenantId)

  if (!tenant) {
    return NextResponse.json({ error: "Tenant not found" }, { status: 404 })
  }

  if (tenant.subscriptionStatus === "suspended" || tenant.subscriptionStatus === "canceled") {
    return NextResponse.json({ error: "Account suspended" }, { status: 403 })
  }

  const response = await handler(request, tenant, apiKeyCtx)

  response.headers.set("X-RateLimit-Limit", String(rateResult.limit))
  response.headers.set("X-RateLimit-Remaining", String(rateResult.remaining))
  response.headers.set("X-RateLimit-Reset", String(Math.ceil(rateResult.resetAt / 1000)))

  return response
}
