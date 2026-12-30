import { NextRequest, NextResponse } from "next/server"
import { withTenantIsolation } from "@/middleware/tenant"
import WebhookEndpoint from "@/models/WebhookEndpoint"
import { dispatchWebhook } from "@/lib/webhooks"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withTenantIsolation(request, async (_req, tenant, _user) => {
    try {
      const endpoint = await WebhookEndpoint.findOne({ _id: id, tenantId: tenant._id })

      if (!endpoint) {
        return NextResponse.json({ error: "Webhook endpoint not found" }, { status: 404 })
      }

      // Dispatch a test event synchronously for this specific endpoint
      await dispatchWebhook(tenant._id!.toString(), "ping", {
        message: "This is a test webhook from WorkPlanner",
        timestamp: new Date().toISOString(),
      })

      return NextResponse.json({ success: true, message: "Test webhook dispatched" })
    } catch (error) {
      console.error("Error dispatching test webhook:", error)
      return NextResponse.json({ error: "Failed to dispatch test webhook" }, { status: 500 })
    }
  })
}
