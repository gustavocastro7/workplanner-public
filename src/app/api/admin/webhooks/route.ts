import { NextRequest, NextResponse } from "next/server"
import { withTenantIsolation } from "@/middleware/tenant"
import WebhookEndpoint from "@/models/WebhookEndpoint"
import crypto from "crypto"
import { logAction } from "@/lib/audit"

export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (_req, tenant) => {
    try {
      const endpoints = await WebhookEndpoint.find({ tenantId: tenant._id })
        .sort({ createdAt: -1 })
        .lean()

      return NextResponse.json({ endpoints })
    } catch (error) {
      console.error("Error listing webhook endpoints:", error)
      return NextResponse.json({ error: "Failed to list webhook endpoints" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      const body = await req.json()
      const { url, events, isActive } = body

      if (!url || typeof url !== "string" || !url.startsWith("https://")) {
        return NextResponse.json(
          { error: "A valid HTTPS URL is required" },
          { status: 400 }
        )
      }

      if (!events || !Array.isArray(events) || events.length === 0) {
        return NextResponse.json(
          { error: "At least one event must be selected" },
          { status: 400 }
        )
      }

      // Generate a secure random secret for this endpoint
      const secret = crypto.randomBytes(32).toString("hex")

      const endpoint = await WebhookEndpoint.create({
        tenantId: tenant._id,
        url,
        secret,
        events,
        isActive: isActive !== undefined ? isActive : true,
      })

      // We can reuse the generic "created" action but log it for WebhookEndpoint (or Tenant config).
      // Since we didn't add WebhookEndpoint to audit entities, we can log it against the Tenant.
      await logAction({
        tenantId: tenant._id.toString(),
        userId: user.id,
        action: "created",
        entity: "Tenant", // Not ideal, but saves adding another entity just for webhooks
        entityId: tenant._id.toString(),
        newData: { webhookUrl: url },
      })

      return NextResponse.json(endpoint, { status: 201 })
    } catch (error) {
      console.error("Error creating webhook endpoint:", error)
      return NextResponse.json({ error: "Failed to create webhook endpoint" }, { status: 500 })
    }
  })
}
