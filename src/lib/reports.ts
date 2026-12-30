import ServiceFact from "@/models/ServiceFact"
import { Provider } from "@/models/Provider"
import Client from "@/models/Client"
import Service from "@/models/Service"
import FinancialAccount from "@/models/FinancialAccount"
import type { PipelineStage } from "mongoose"
import type { ReportColumn } from "@/lib/export"
import { formatCalendarDay } from "@/lib/timezone"

export const REPORT_COLUMNS: Record<string, ReportColumn[]> = {
  agenda: [
    { key: "date", label: "Data" },
    { key: "startTime", label: "Início" },
    { key: "endTime", label: "Fim" },
    { key: "client", label: "Cliente" },
    { key: "location", label: "Localização" },
    { key: "service", label: "Serviço" },
    { key: "provider", label: "Provedor" },
    { key: "status", label: "Status" },
  ],
  providers: [
    { key: "name", label: "Nome" },
    { key: "email", label: "Email" },
    { key: "isActive", label: "Ativo" },
    { key: "executedCount", label: "Serviços executados" },
    { key: "totalEarned", label: "Total recebido" },
  ],
  clients: [
    { key: "name", label: "Nome" },
    { key: "email", label: "Email" },
    { key: "status", label: "Status" },
    { key: "executedCount", label: "Serviços recebidos" },
    { key: "totalCharged", label: "Total cobrado" },
  ],
  services: [
    { key: "name", label: "Nome" },
    { key: "category", label: "Categoria" },
    { key: "appointmentCount", label: "Total de agendamentos" },
  ],
  financial: [
    { key: "date", label: "Data" },
    { key: "client", label: "Cliente" },
    { key: "provider", label: "Provedor" },
    { key: "clientCharge", label: "Cobrado" },
    { key: "providerPayment", label: "Pago ao provedor" },
    { key: "expensesTotal", label: "Despesas" },
    { key: "profit", label: "Lucro" },
  ],
  receivables: [
    { key: "clientName", label: "Cliente" },
    { key: "amount", label: "Valor" },
    { key: "status", label: "Status" },
    { key: "dueDate", label: "Vencimento" },
  ],
  payables: [
    { key: "providerName", label: "Provedor" },
    { key: "amount", label: "Valor" },
    { key: "status", label: "Status" },
    { key: "dueDate", label: "Vencimento" },
  ],
  profit: [
    { key: "date", label: "Data" },
    { key: "client", label: "Cliente" },
    { key: "service", label: "Serviço" },
    { key: "clientCharge", label: "Cobrado" },
    { key: "providerPayment", label: "Pago ao provedor" },
    { key: "expensesTotal", label: "Despesas" },
    { key: "profit", label: "Lucro" },
  ],
}

interface DateRange {
  from?: string | null
  to?: string | null
}

function dateFilter(range: DateRange) {
  if (!range.from && !range.to) return {}
  const filter: Record<string, Date> = {}
  if (range.from) filter.$gte = new Date(range.from)
  if (range.to) filter.$lte = new Date(range.to)
  return { date: filter }
}

interface NamedRef {
  name?: string
}

interface FactNames {
  clientSnapshot?: NamedRef
  clientId?: unknown
  providerSnapshot?: NamedRef
  providerId?: unknown
  items?: { serviceSnapshot?: NamedRef }[]
}

function clientName(f: FactNames) {
  return f.clientSnapshot?.name || (f.clientId as NamedRef | null | undefined)?.name || ""
}

function providerName(f: FactNames, fallback: string) {
  return f.providerSnapshot?.name || (f.providerId as NamedRef | null | undefined)?.name || fallback
}

function serviceNames(f: FactNames) {
  return (f.items ?? [])
    .map((i) => i.serviceSnapshot?.name)
    .filter(Boolean)
    .join(", ")
}

export async function getAgendaReport(tenantId: unknown, range: DateRange) {
  const facts = await ServiceFact.find({ tenantId, ...dateFilter(range) })
    .populate("clientId", "name")
    .populate("locationId", "name")
    .populate("providerId", "name")
    .sort({ date: 1, startTime: 1 })
    .lean()

  return facts.map((a) => ({
    date: formatCalendarDay(a.date),
    startTime: a.startTime,
    endTime: a.endTime,
    client: clientName(a),
    location:
      a.locationNote ||
      a.locationSnapshot?.name ||
      (a.locationId as unknown as NamedRef | null | undefined)?.name ||
      "Local a combinar",
    service: serviceNames(a),
    provider: providerName(a, "Sem provedor"),
    status: a.status,
  }))
}

export async function getProvidersReport(tenantId: unknown) {
  const providers = await Provider.find({ tenantId }).lean()
  const totals = await ServiceFact.aggregate([
    { $match: { tenantId, status: "executed", providerId: { $ne: null } } },
    { $group: { _id: "$providerId", count: { $sum: 1 }, total: { $sum: "$totalProviderPayment" } } },
  ])
  const totalsByProvider = new Map(totals.map((t) => [t._id.toString(), t]))

  return providers.map((p) => {
    const t = totalsByProvider.get(p._id.toString())
    return {
      name: p.name,
      email: p.email || "",
      isActive: p.isActive ? "Sim" : "Não",
      executedCount: t?.count ?? 0,
      totalEarned: (t?.total ?? 0).toFixed(2),
    }
  })
}

export async function getClientsReport(tenantId: unknown) {
  const clients = await Client.find({ tenantId }).lean()
  const totals = await ServiceFact.aggregate([
    { $match: { tenantId, status: "executed" } },
    { $group: { _id: "$clientId", count: { $sum: 1 }, total: { $sum: "$totalToCharge" } } },
  ])
  const totalsByClient = new Map(totals.map((t) => [t._id.toString(), t]))

  return clients.map((c) => {
    const t = totalsByClient.get(c._id.toString())
    return {
      name: c.name,
      email: c.email,
      status: c.status,
      executedCount: t?.count ?? 0,
      totalCharged: (t?.total ?? 0).toFixed(2),
    }
  })
}

export async function getServicesReport(tenantId: unknown) {
  const services = await Service.find({ tenantId }).lean()
  const totals = await ServiceFact.aggregate([
    { $match: { tenantId } },
    { $unwind: "$items" },
    { $group: { _id: "$items.serviceId", count: { $sum: 1 } } },
  ])
  const totalsByService = new Map(totals.map((t) => [t._id.toString(), t.count]))

  return services.map((s) => ({
    name: s.name,
    category: s.category,
    appointmentCount: totalsByService.get(s._id.toString()) ?? 0,
  }))
}

export async function getFinancialReport(tenantId: unknown, range: DateRange) {
  const facts = await ServiceFact.find({ tenantId, status: "executed", ...dateFilter(range) })
    .populate("clientId", "name")
    .populate("providerId", "name")
    .sort({ date: 1 })
    .lean()

  return facts.map((a) => ({
    date: formatCalendarDay(a.date),
    client: clientName(a),
    provider: providerName(a, "Sem provedor"),
    clientCharge: a.totalToCharge.toFixed(2),
    providerPayment: a.totalProviderPayment.toFixed(2),
    expensesTotal: a.expensesTotal.toFixed(2),
    profit: a.profit.toFixed(2),
  }))
}

export const getProfitReport = async (tenantId: unknown, range: DateRange) => {
  const facts = await ServiceFact.find({ tenantId, status: "executed", ...dateFilter(range) })
    .populate("clientId", "name")
    .sort({ date: 1 })
    .lean()

  return facts.map((a) => ({
    date: formatCalendarDay(a.date),
    client: clientName(a),
    service: serviceNames(a),
    clientCharge: a.totalToCharge.toFixed(2),
    providerPayment: a.totalProviderPayment.toFixed(2),
    expensesTotal: a.expensesTotal.toFixed(2),
    profit: a.profit.toFixed(2),
  }))
}

async function ledgerReport(tenantId: unknown, type: "client" | "provider") {
  const collection = type === "client" ? "clients" : "providers"
  const nameField = type === "client" ? "clientName" : "providerName"
  const pipeline: PipelineStage[] = [
    { $match: { tenantId, type } },
    { $unwind: "$transactions" },
    { $lookup: { from: collection, localField: "ownerId", foreignField: "_id", as: "owner" } },
    { $unwind: { path: "$owner", preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        [nameField]: "$owner.name",
        amount: "$transactions.amount",
        status: "$transactions.status",
        dueDate: "$transactions.dueDate",
      },
    },
    { $sort: { dueDate: 1 } },
  ]
  const rows = await FinancialAccount.aggregate(pipeline)
  return rows.map((r) => ({
    ...r,
    amount: Number(r.amount).toFixed(2),
    dueDate: r.dueDate ? new Date(r.dueDate).toLocaleDateString("pt-BR") : "",
  }))
}

export const getReceivablesReport = (tenantId: unknown) => ledgerReport(tenantId, "client")
export const getPayablesReport = (tenantId: unknown) => ledgerReport(tenantId, "provider")

// FR-035: a canceled appointment that already accrued financial activity gets
// reported from three angles instead of one generic line, so each
// stakeholder sees only what's relevant to them for reconciliation.
export async function getCancellationFinancialReport(tenantId: unknown, range: DateRange) {
  const facts = await ServiceFact.find({
    tenantId,
    status: "canceled",
    $or: [{ totalToCharge: { $gt: 0 } }, { totalProviderPayment: { $gt: 0 } }],
    ...dateFilter(range),
  })
    .populate("clientId", "name")
    .populate("providerId", "name")
    .sort({ date: -1 })
    .lean()

  return {
    providerSection: facts
      .filter((a) => a.providerId && a.totalProviderPayment > 0)
      .map((a) => ({
        date: formatCalendarDay(a.date),
        provider: providerName(a, ""),
        amountOwed: a.totalProviderPayment.toFixed(2),
        note: "Agendamento cancelado — verificar se o pagamento ao provedor já foi processado",
      })),
    ownerSection: facts.map((a) => ({
      date: formatCalendarDay(a.date),
      client: clientName(a),
      provider: providerName(a, "Sem provedor"),
      revenueLost: a.totalToCharge.toFixed(2),
      costAvoided: a.totalProviderPayment.toFixed(2),
      netImpact: (a.totalProviderPayment - a.totalToCharge).toFixed(2),
    })),
    adminClientSection: facts
      .filter((a) => a.totalToCharge > 0)
      .map((a) => ({
        date: formatCalendarDay(a.date),
        client: clientName(a),
        amountCharged: a.totalToCharge.toFixed(2),
        note: "Verificar se um reembolso ou crédito é devido ao cliente",
      })),
  }
}
