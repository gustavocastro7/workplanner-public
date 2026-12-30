import { connectDB } from "@/lib/db"
import { generateAgendaEmail, getNextDayAppointments } from "@/lib/notifications"
import { sendTrackedEmail } from "@/lib/email"
import Tenant from "@/models/Tenant"
import { Provider } from "@/models/Provider"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  if (process.env.CRON_SECRET) {
    const authHeader = request.headers.get("authorization")
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
  }

  try {
    await connectDB()

    const now = new Date()

    const tomorrow = new Date(now)
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
    tomorrow.setUTCHours(0, 0, 0, 0)

    const tenants = await Tenant.find({ "settings.emailNotifications": true })
      .select("name settings.dailyAgendaSendTime")
      .lean()

    const results = {
      processed: tenants.length,
      providersContacted: 0,
      emailsSent: 0,
      emailsFailed: 0,
    }

    // Vercel Hobby plan allows only one cron invocation per day, so this runs once
    // at a fixed UTC hour (vercel.json) and sends to every tenant regardless of
    // their configured dailyAgendaSendTime — that per-tenant setting only takes
    // effect again on a Pro plan with sub-daily cron scheduling.
    for (const tenant of tenants) {
      const providers = await Provider.find({
        tenantId: tenant._id,
        isActive: true,
        email: { $exists: true, $ne: null },
      })
        .select("name email")
        .lean()

      for (const provider of providers) {
        if (!provider.email) continue

        results.providersContacted++

        const appointments = await getNextDayAppointments(tenant._id, provider._id, tomorrow)

        if (appointments.length === 0) continue

        const dateStr = tomorrow.toISOString().split("T")[0]
        const { subject, html } = generateAgendaEmail({
          providerName: provider.name,
          tenantName: tenant.name,
          appointments,
          date: dateStr,
        })

        const result = await sendTrackedEmail({
          tenantId: tenant._id,
          to: provider.email,
          type: "daily_agenda",
          subject,
          html,
        })

        if (result.status === "sent") {
          results.emailsSent++
        } else {
          results.emailsFailed++
        }
      }
    }

    return NextResponse.json(results)
  } catch (error) {
    console.error("Error sending daily agendas:", error)
    return NextResponse.json({ error: "Failed to send daily agendas" }, { status: 500 })
  }
}
