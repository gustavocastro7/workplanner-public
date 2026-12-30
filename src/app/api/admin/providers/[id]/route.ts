import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { Provider } from "@/models/Provider"
import ServiceFact from "@/models/ServiceFact"
import { startOfTenantToday, tenantTimezone } from "@/lib/timezone"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const provider = await Provider.findOne({ _id: id, tenantId: tenant._id }).lean()

      if (!provider) {
        return NextResponse.json({ error: "Provider not found" }, { status: 404 })
      }

      return NextResponse.json(provider)
    } catch (error) {
      console.error("Error fetching provider:", error)
      return NextResponse.json({ error: "Failed to fetch provider" }, { status: 500 })
    }
  })
}

// FR-031: deactivating a provider unlinks their future appointments (marking
// them open/unassigned instead of deleting them) and flags the change so the
// company admin sees it needs attention.
async function unlinkFutureAppointments(tenantId: unknown, providerId: string, timeZone: string) {
  const result = await ServiceFact.updateMany(
    {
      tenantId,
      providerId,
      // D-010: "future" starts at the tenant's own midnight — setHours() would
      // resolve against the server's zone and could skip or sweep in a day.
      date: { $gte: startOfTenantToday(timeZone) },
      status: { $nin: ["executed", "canceled"] },
    },
    { $unset: { providerId: "", providerSnapshot: "" } }
  )
  return result.modifiedCount
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      await connectDB()

      const body = await req.json()
      const { name, document, email, phone, pixKey, bank, agency, account, isActive } = body

      const existing = await Provider.findOne({ _id: id, tenantId: tenant._id })
      if (!existing) {
        return NextResponse.json({ error: "Provider not found" }, { status: 404 })
      }

      const wasActive = existing.isActive
      existing.set({ name, document, email, phone, pixKey, bank, agency, account, isActive })
      await existing.save()

      let unlinkedAppointments = 0
      if (wasActive && isActive === false) {
        unlinkedAppointments = await unlinkFutureAppointments(tenant._id, id, tenantTimezone(tenant))
        // D-012: deactivation silently unassigns future appointments (FR-031),
        // so the count belongs in the trail alongside the state change.
        await logAction({
          tenantId: tenant._id,
          userId: user.id,
          action: "deactivated",
          entity: "Provider",
          entityId: existing._id,
          oldData: { isActive: true },
          newData: { isActive: false, unlinkedAppointments },
        })
      }

      return NextResponse.json({ ...existing.toObject(), unlinkedAppointments })
    } catch (error) {
      console.error("Error updating provider:", error)
      return NextResponse.json({ error: "Failed to update provider" }, { status: 500 })
    }
  })
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      await connectDB()

      const provider = await Provider.findOneAndDelete({ _id: id, tenantId: tenant._id })

      if (!provider) {
        return NextResponse.json({ error: "Provider not found" }, { status: 404 })
      }

      const unlinkedAppointments = await unlinkFutureAppointments(tenant._id, id, tenantTimezone(tenant))

      await logAction({
        tenantId: tenant._id,
        userId: user.id,
        action: "deleted",
        entity: "Provider",
        entityId: provider._id,
        oldData: { name: provider.name, isActive: provider.isActive },
        newData: { unlinkedAppointments },
      })

      return NextResponse.json({ success: true, unlinkedAppointments })
    } catch (error) {
      console.error("Error deleting provider:", error)
      return NextResponse.json({ error: "Failed to delete provider" }, { status: 500 })
    }
  })
}
