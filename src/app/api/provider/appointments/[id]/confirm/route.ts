import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { Provider } from "@/models/Provider"
import ServiceFact from "@/models/ServiceFact"
import { executeServiceFact } from "@/lib/service-fact/execution"
import { NextRequest, NextResponse } from "next/server"

// FR-012: a provider confirms execution and may add observations, visible to
// the company admin. Authorization: the service fact must belong to the
// Provider record linked to the logged-in user for this tenant.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      await connectDB()

      const provider = await Provider.findOne({ userId: user.id, tenantId: tenant._id })
      if (!provider) {
        return NextResponse.json({ error: "No provider profile linked to this account for this workspace" }, { status: 403 })
      }

      const fact = await ServiceFact.findOne({ _id: id, tenantId: tenant._id })
      if (!fact) {
        return NextResponse.json({ error: "Service fact not found" }, { status: 404 })
      }
      if (!fact.providerId || fact.providerId.toString() !== provider._id.toString()) {
        return NextResponse.json({ error: "This service fact is not assigned to you" }, { status: 403 })
      }

      if (fact.status === "canceled") {
        return NextResponse.json({ error: "A canceled service fact cannot be confirmed" }, { status: 409 })
      }
      if (fact.executedAt && fact.status !== "executed") {
        return NextResponse.json({ error: "This service fact was reopened; ask the company admin" }, { status: 409 })
      }

      const body = await req.json().catch(() => ({}))
      const { executionNotes } = body

      const fieldSummary: string[] = []
      if (fact.checkedInAt) fieldSummary.push(`Check-in: ${fact.checkedInAt.toISOString()}`)
      if (fact.photos?.length) fieldSummary.push(`Fotos: ${fact.photos.length}`)
      if (fact.signature) fieldSummary.push(`Assinatura: ${fact.signature.clientName || "capturada"}`)

      let nextNotes: string | undefined
      if (fieldSummary.length > 0) {
        const prefix = fieldSummary.join(" | ")
        nextNotes = executionNotes ? `${prefix}\n\n${executionNotes}` : prefix
      } else if (executionNotes !== undefined) {
        nextNotes = executionNotes
      }
      const notesUpdate = nextNotes !== undefined ? { executionNotes: nextNotes } : {}

      if (fact.executedAt) {
        const updated = await ServiceFact.findOneAndUpdate(
          { _id: fact._id, tenantId: tenant._id },
          { $set: notesUpdate },
          { new: true }
        )
        if (!updated) {
          return NextResponse.json({ error: "Service fact not found" }, { status: 404 })
        }
        return NextResponse.json(updated.toObject())
      }

      const execution = await executeServiceFact({
        tenantId: tenant._id,
        fact,
        providerId: fact.providerId,
        totals: { totalToCharge: fact.totalToCharge, totalProviderPayment: fact.totalProviderPayment },
        set: notesUpdate,
      })
      if (execution.outcome === "conflict") {
        return NextResponse.json({ error: "Service fact was already executed" }, { status: 409 })
      }
      if (execution.outcome === "ledger_failed") {
        return NextResponse.json({ error: "Failed to record the financial entries; execution was reverted" }, { status: 500 })
      }

      return NextResponse.json(execution.updated.toObject())
    } catch (error) {
      console.error("Error confirming service fact:", error)
      return NextResponse.json({ error: "Failed to confirm service fact" }, { status: 500 })
    }
  })
}
