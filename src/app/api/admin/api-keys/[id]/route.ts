import { withTenantIsolation } from "@/middleware/tenant"
import { revokeApiKey } from "@/lib/api-keys"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withTenantIsolation(request, async (_req, tenant, user) => {
    try {
      const tenantId = tenant._id?.toString() ?? ''
      const deleted = await revokeApiKey(tenantId, id)

      if (!deleted) {
        return NextResponse.json({ error: "API key not found" }, { status: 404 })
      }

      await logAction({
        tenantId: tenant._id?.toString() ?? '',
        userId: user.id,
        action: "api_key_revoked",
        entity: "ApiKey",
        entityId: id,
        newData: {},
      })

      return NextResponse.json({ success: true })
    } catch (error) {
      console.error("Error revoking API key:", error)
      return NextResponse.json({ error: "Failed to revoke API key" }, { status: 500 })
    }
  })
}
