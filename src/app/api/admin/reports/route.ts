import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import {
  REPORT_COLUMNS,
  getAgendaReport,
  getProvidersReport,
  getClientsReport,
  getServicesReport,
  getFinancialReport,
  getProfitReport,
  getReceivablesReport,
  getPayablesReport,
  getCancellationFinancialReport,
} from "@/lib/reports"
import { toCSV, toExcelBuffer, toPDFBuffer } from "@/lib/export"
import { NextRequest, NextResponse } from "next/server"

const REPORT_TYPES: Record<string, (tenantId: unknown, range: { from: string | null; to: string | null }) => Promise<unknown>> = {
  agenda: getAgendaReport,
  providers: (t) => getProvidersReport(t),
  clients: (t) => getClientsReport(t),
  services: (t) => getServicesReport(t),
  financial: getFinancialReport,
  profit: getProfitReport,
  receivables: (t) => getReceivablesReport(t),
  payables: (t) => getPayablesReport(t),
}

// FR-026: agenda, providers, clients, financial, receivables, payments,
// services, and profit reports, exportable as JSON, CSV, Excel, or PDF.
// FR-035's cancellation report is JSON-only (see route body) — its
// three-section shape doesn't flatten cleanly into one exportable table.
export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const { searchParams } = new URL(req.url)
      const type = searchParams.get("type") || "agenda"
      const format = searchParams.get("format") || "json"
      const from = searchParams.get("from")
      const to = searchParams.get("to")

      if (type === "cancellations") {
        const report = await getCancellationFinancialReport(tenant._id, { from, to })
        return NextResponse.json(report)
      }

      const loader = REPORT_TYPES[type]
      if (!loader) {
        return NextResponse.json({ error: `Unknown report type: ${type}` }, { status: 400 })
      }

      const rows = (await loader(tenant._id, { from, to })) as Record<string, unknown>[]
      const columns = REPORT_COLUMNS[type]

      if (format === "json") {
        return NextResponse.json({ rows })
      }
      if (format === "csv") {
        return new NextResponse(toCSV(columns, rows), {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="${type}-report.csv"`,
          },
        })
      }
      if (format === "xlsx") {
        const buffer = await toExcelBuffer(type, columns, rows)
        return new NextResponse(new Uint8Array(buffer), {
          headers: {
            "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "Content-Disposition": `attachment; filename="${type}-report.xlsx"`,
          },
        })
      }
      if (format === "pdf") {
        const buffer = await toPDFBuffer(`Relatório: ${type}`, columns, rows)
        return new NextResponse(new Uint8Array(buffer), {
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="${type}-report.pdf"`,
          },
        })
      }

      return NextResponse.json({ error: `Unknown format: ${format}` }, { status: 400 })
    } catch (error) {
      console.error("Error generating report:", error)
      return NextResponse.json({ error: "Failed to generate report" }, { status: 500 })
    }
  })
}
