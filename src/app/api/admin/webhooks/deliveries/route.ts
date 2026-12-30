import { NextRequest, NextResponse } from "next/server"
import { withTenantIsolation } from "@/middleware/tenant"
import WebhookDelivery from "@/models/WebhookDelivery"

export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant, _user) => {
    try {
      const url = new URL(req.url)
      const endpointId = url.searchParams.get("endpointId")
      
      const limit = parseInt(url.searchParams.get("limit") || "50", 10)
      const offset = parseInt(url.searchParams.get("offset") || "0", 10)

      const query: any = { tenantId: tenant._id }
      if (endpointId) {
        query.endpointId = endpointId
      }

      const [deliveries, total] = await Promise.all([
        WebhookDelivery.find(query)
          .sort({ createdAt: -1 })
          .skip(offset)
          .limit(limit)
          .populate("endpointId", "url")
          .lean(),
        WebhookDelivery.countDocuments(query),
      ])

      return NextResponse.json({ deliveries, total, limit, offset })
    } catch (error) {
      console.error("Error listing webhook deliveries:", error)
      return NextResponse.json({ error: "Failed to list webhook deliveries" }, { status: 500 })
    }
  })
}
