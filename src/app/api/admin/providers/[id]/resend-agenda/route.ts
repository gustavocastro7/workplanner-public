import { NextRequest, NextResponse } from "next/server"
import { withTenantIsolation } from "@/middleware/tenant"
import { generateAgendaEmail, getNextDayAppointments } from "@/lib/notifications"
import { sendTrackedEmail } from "@/lib/email"
import { Provider } from "@/models/Provider"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withTenantIsolation(request, async (req, tenant, user) => {
    const tenantId = tenant._id?.toString() ?? ''
    const { id } = await params
    const provider = await Provider.findOne({
      _id: id,
      tenantId: tenant._id,
    }).lean()

    if (!provider) {
      return NextResponse.json({ error: "Provider not found" }, { status: 404 })
    }

    if (!provider.email) {
      return NextResponse.json({ error: "Provider has no email" }, { status: 400 })
    }

    const tomorrow = new Date()
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
    tomorrow.setUTCHours(0, 0, 0, 0)

    const appointments = await getNextDayAppointments(tenantId, provider._id, tomorrow)

    if (appointments.length === 0) {
      return NextResponse.json({ sent: false, reason: "No upcoming appointments" })
    }

    const dateStr = tomorrow.toISOString().split("T")[0]
    const { subject, html } = generateAgendaEmail({
      providerName: provider.name,
      tenantName: tenant.name ?? '',
      appointments,
      date: dateStr,
    })

    await sendTrackedEmail({
      tenantId,
      to: provider.email,
      type: "daily_agenda",
      subject,
      html,
    })

    return NextResponse.json({ sent: true, appointmentCount: appointments.length })
  })
}
