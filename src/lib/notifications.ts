import type { IServiceFact } from "@/models/ServiceFact"
import ServiceFact from "@/models/ServiceFact"

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

interface AppointmentEmailData {
  clientName: string
  locationAddress: string
  serviceName: string
  date: string
  startTime: string
  endTime: string
  notes?: string
}

interface GenerateAgendaEmailParams {
  providerName: string
  tenantName: string
  appointments: AppointmentEmailData[]
  date: string
}

export function generateAgendaEmail(params: GenerateAgendaEmailParams): { subject: string; html: string } {
  const { providerName, tenantName, appointments, date } = params

  const subject = `${tenantName} - Agenda for ${date}`

  const rows = appointments
    .map(
      (apt) => `
      <tr style="background-color: ${apt.notes ? "#fff8e1" : "#ffffff"};">
        <td style="padding: 8px 12px; border-bottom: 1px solid #e0e0e0; color: #333333;">${escapeHtml(apt.startTime)}-${escapeHtml(apt.endTime)}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e0e0e0; color: #333333;">${escapeHtml(apt.clientName)}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e0e0e0; color: #333333;">${escapeHtml(apt.locationAddress)}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e0e0e0; color: #333333;">${escapeHtml(apt.serviceName)}</td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e0e0e0; color: #666666;">${apt.notes ? escapeHtml(apt.notes) : "-"}</td>
      </tr>`
    )
    .join("")

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"></head>
<body style="margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; background-color: #f5f5f5;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f5f5f5; padding: 20px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" style="background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
          <tr>
            <td style="background-color: #1a56db; padding: 24px 32px;">
              <h1 style="margin: 0; color: #ffffff; font-size: 18px; font-weight: 600;">${escapeHtml(tenantName)}</h1>
              <p style="margin: 4px 0 0; color: #bfdbfe; font-size: 14px;">Daily Agenda</p>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 32px;">
              <p style="margin: 0 0 4px; color: #666666; font-size: 13px;">Good morning, ${escapeHtml(providerName)}</p>
              <p style="margin: 0 0 20px; color: #333333; font-size: 15px;">Here is your agenda for <strong>${escapeHtml(date)}</strong>:</p>
              <table width="100%" cellpadding="0" cellspacing="0" style="border: 1px solid #e0e0e0; border-radius: 4px;">
                <tr style="background-color: #f0f4ff;">
                  <th style="padding: 10px 12px; text-align: left; font-size: 12px; color: #555555; text-transform: uppercase; border-bottom: 2px solid #d0d8f0;">Time</th>
                  <th style="padding: 10px 12px; text-align: left; font-size: 12px; color: #555555; text-transform: uppercase; border-bottom: 2px solid #d0d8f0;">Client</th>
                  <th style="padding: 10px 12px; text-align: left; font-size: 12px; color: #555555; text-transform: uppercase; border-bottom: 2px solid #d0d8f0;">Location</th>
                  <th style="padding: 10px 12px; text-align: left; font-size: 12px; color: #555555; text-transform: uppercase; border-bottom: 2px solid #d0d8f0;">Service</th>
                  <th style="padding: 10px 12px; text-align: left; font-size: 12px; color: #555555; text-transform: uppercase; border-bottom: 2px solid #d0d8f0;">Notes</th>
                </tr>
                ${rows}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding: 16px 32px; background-color: #f9fafb; border-top: 1px solid #e0e0e0; text-align: center;">
              <p style="margin: 0; color: #999999; font-size: 12px;">This is an automated message from WorkPlanner</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  return { subject, html }
}

type FactDoc = Pick<
  IServiceFact,
  "clientSnapshot" | "locationSnapshot" | "locationNote" | "items" | "date" | "startTime" | "endTime" | "notes"
>

export async function getNextDayAppointments(
  tenantId: unknown,
  providerId: unknown,
  targetDate: Date
): Promise<AppointmentEmailData[]> {
  const startOfDay = new Date(targetDate)
  startOfDay.setUTCHours(0, 0, 0, 0)

  const endOfDay = new Date(targetDate)
  endOfDay.setUTCHours(23, 59, 59, 999)

  const facts = (await ServiceFact.find({
    tenantId,
    providerId,
    date: { $gte: startOfDay, $lte: endOfDay },
    status: { $in: ["scheduled", "confirmed"] },
  })
    .sort({ startTime: 1 })
    .lean()) as unknown as FactDoc[]

  return facts.map((fact) => {
    const location = fact.locationSnapshot
    const serviceNames = (fact.items ?? [])
      .map((item) => item.serviceSnapshot?.name)
      .filter(Boolean)
      .join(", ")
    const appointmentData: AppointmentEmailData = {
      clientName: fact.clientSnapshot?.name || "Unknown Client",
      locationAddress: location?.address || fact.locationNote || location?.name || "Unknown Location",
      serviceName: serviceNames || "Unknown Service",
      date: fact.date.toISOString().split("T")[0],
      startTime: fact.startTime,
      endTime: fact.endTime,
    }
    if (fact.notes) appointmentData.notes = fact.notes
    return appointmentData
  })
}
