import { NextRequest, NextResponse } from "next/server"
import { withTenantIsolation } from "@/middleware/tenant"
import WebhookEndpoint from "@/models/WebhookEndpoint"

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant, _user) => {
    try {
      const body = await req.json()
      const { url, events, isActive } = body

      const updateData: any = {}
      
      if (url !== undefined) {
        if (typeof url !== "string" || !url.startsWith("https://")) {
          return NextResponse.json({ error: "A valid HTTPS URL is required" }, { status: 400 })
        }
        updateData.url = url
      }

      if (events !== undefined) {
        if (!Array.isArray(events) || events.length === 0) {
          return NextResponse.json({ error: "At least one event must be selected" }, { status: 400 })
        }
        updateData.events = events
      }

      if (isActive !== undefined) {
        updateData.isActive = Boolean(isActive)
      }

      const updated = await WebhookEndpoint.findOneAndUpdate(
        { _id: id, tenantId: tenant._id },
        updateData,
        { new: true }
      )

      if (!updated) {
        return NextResponse.json({ error: "Webhook endpoint not found" }, { status: 404 })
      }

      return NextResponse.json(updated)
    } catch (error) {
      console.error("Error updating webhook endpoint:", error)
      return NextResponse.json({ error: "Failed to update webhook endpoint" }, { status: 500 })
    }
  })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withTenantIsolation(request, async (_req, tenant, _user) => {
    try {
      const deleted = await WebhookEndpoint.findOneAndDelete({ _id: id, tenantId: tenant._id })

      if (!deleted) {
        return NextResponse.json({ error: "Webhook endpoint not found" }, { status: 404 })
      }

      // We do not delete past deliveries to keep a history, they will just fail if retried.

      return NextResponse.json({ success: true })
    } catch (error) {
      console.error("Error deleting webhook endpoint:", error)
      return NextResponse.json({ error: "Failed to delete webhook endpoint" }, { status: 500 })
    }
  })
}
