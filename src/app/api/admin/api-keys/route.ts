import { withTenantIsolation } from "@/middleware/tenant"
import { createApiKey, listApiKeys } from "@/lib/api-keys"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (_req, tenant) => {
    try {
      const tenantId = tenant._id?.toString() ?? ''
      const keys = await listApiKeys(tenantId)
      return NextResponse.json({ apiKeys: keys })
    } catch (error) {
      console.error("Error listing API keys:", error)
      return NextResponse.json({ error: "Failed to list API keys" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      const body = await req.json()
      const { label, expiresAt } = body

      if (!label || typeof label !== "string" || label.trim().length === 0) {
        return NextResponse.json({ error: "Label is required" }, { status: 400 })
      }

      const tenantId = tenant._id?.toString() ?? ''
      const result = await createApiKey(tenantId, label.trim(), expiresAt ? new Date(expiresAt) : undefined)

      await logAction({
        tenantId,
        userId: user.id,
        action: "api_key_created",
        entity: "ApiKey",
        entityId: result.prefix,
        newData: { label: result.label, prefix: result.prefix },
      })

      return NextResponse.json(result, { status: 201 })
    } catch (error) {
      console.error("Error creating API key:", error)
      return NextResponse.json({ error: "Failed to create API key" }, { status: 500 })
    }
  })
}
