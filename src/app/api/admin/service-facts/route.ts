import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"
import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import ServiceFact from "@/models/ServiceFact"
import Client from "@/models/Client"
import { Provider } from "@/models/Provider"
import Location from "@/models/Location"
import Service from "@/models/Service"
import { expandOccurrences, validateRecurrence, type Recurrence } from "@/lib/recurrence"
import { logAction } from "@/lib/audit"
import { dispatchWebhook } from "@/lib/webhooks"
import { computeFactTotals, computeItemTotal } from "@/lib/service-fact/totals"
import {
  buildClientSnapshot,
  buildItemSnapshot,
  buildLocationSnapshot,
  buildProviderSnapshot,
} from "@/lib/service-fact/snapshots"
import { buildProviderOverlapFilter } from "@/lib/service-fact/overlaps"
import { isValidTimeOfDay, validateFactPayload, type FactItemPayload } from "@/lib/service-fact/validation"

interface ItemInput extends FactItemPayload {
  notes?: string
}

interface ExpenseInput {
  description: string
  amount: number
  serviceItemId?: string
  category?: string
}

interface CreditInput {
  description: string
  amount: number
}

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 })
}

function isId(value: unknown): value is string {
  return typeof value === "string" && mongoose.isValidObjectId(value)
}

export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const { searchParams } = new URL(req.url)
      const clientId = searchParams.get("clientId")
      const locationId = searchParams.get("locationId")
      const providerId = searchParams.get("providerId")
      const serviceId = searchParams.get("serviceId")
      const status = searchParams.get("status")
      const from = searchParams.get("from")
      const to = searchParams.get("to")

      for (const id of [clientId, locationId, providerId, serviceId]) {
        if (id && !isId(id)) return badRequest("Invalid id filter")
      }

      const query: Record<string, unknown> = { tenantId: tenant._id }
      if (clientId) query.clientId = clientId
      if (locationId) query.locationId = locationId
      if (providerId) query.providerId = providerId
      if (serviceId) query["items.serviceId"] = serviceId
      if (status) query.status = status
      if (from || to) {
        const range: Record<string, Date> = {}
        if (from) range.$gte = new Date(from)
        if (to) range.$lte = new Date(to)
        query.date = range
      }

      const facts = await ServiceFact.find(query)
        .select("-executionNotes -recurrence -photos -signature -__v")
        .populate("clientId", "name")
        .populate("locationId", "name city state")
        .populate("providerId", "name")
        .sort({ date: 1, startTime: 1 })
        .lean()

      return NextResponse.json({ facts })
    } catch (error) {
      console.error("Error fetching service facts:", error)
      return NextResponse.json({ error: "Failed to fetch service facts" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      await connectDB()

      const body = await req.json()
      const { clientId, locationId, locationNote, providerId, date, startTime, endTime, notes } = body
      const items: ItemInput[] = body.items
      const expenses: ExpenseInput[] = body.expenses ?? []
      const credits: CreditInput[] = body.credits ?? []

      if (!clientId || !date || !startTime || !endTime || !Array.isArray(items)) {
        return badRequest("clientId, date, startTime, endTime, and items are required")
      }
      if (!Array.isArray(expenses) || !Array.isArray(credits)) {
        return badRequest("expenses and credits must be arrays")
      }
      if (!isId(clientId) || (locationId && !isId(locationId)) || (providerId && !isId(providerId))) {
        return badRequest("Invalid id")
      }
      if (items.some((item) => !isId(item?.serviceId))) {
        return badRequest("Each item requires a valid serviceId")
      }
      if (Number.isNaN(new Date(date).getTime())) {
        return badRequest("date is invalid")
      }

      const validation = validateFactPayload({ items, expenses, credits })
      if (!validation.ok) return badRequest(validation.error)

      if (typeof startTime !== "string" || typeof endTime !== "string" || !isValidTimeOfDay(startTime) || !isValidTimeOfDay(endTime)) {
        return badRequest("startTime and endTime must be HH:MM")
      }
      if (endTime <= startTime) return badRequest("endTime must be after startTime")

      const [client, provider, location] = await Promise.all([
        Client.findOne({ _id: clientId, tenantId: tenant._id }).lean(),
        providerId ? Provider.findOne({ _id: providerId, tenantId: tenant._id }).lean() : null,
        locationId ? Location.findOne({ _id: locationId, tenantId: tenant._id }).lean() : null,
      ])
      if (!client) return badRequest("Client not found")
      if (providerId && !provider) return badRequest("Provider not found")
      if (locationId && !location) return badRequest("Location not found")

      const serviceIds = [...new Set(items.map((item) => item.serviceId))]
      const services = await Service.find({ _id: { $in: serviceIds }, tenantId: tenant._id }).lean()
      const serviceById = new Map(services.map((service) => [String(service._id), service]))
      if (serviceById.size !== serviceIds.length) return badRequest("Service not found")

      if (!locationId && !locationNote && items.some((item) => serviceById.get(item.serviceId)!.requiresLocation !== false)) {
        return badRequest("locationId or locationNote is required for this service")
      }

      let recurrence: Recurrence | undefined
      if (body.recurrence !== undefined && body.recurrence !== null) {
        const parsed = validateRecurrence(body.recurrence)
        if (!parsed.ok) return badRequest(parsed.error)
        recurrence = parsed.value
      }

      const days = recurrence ? expandOccurrences(date, recurrence) : [date]
      if (days.length === 0) return badRequest("recurrence.until is before the start date")

      const itemIds = new Map<string, mongoose.Types.ObjectId>()
      const factItems = items.map((item) => {
        const _id = new mongoose.Types.ObjectId()
        if (item._id) itemIds.set(item._id, _id)
        return {
          _id,
          ...buildItemSnapshot(serviceById.get(item.serviceId)!),
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discount: item.discount ?? 0,
          providerPayment: item.providerPayment,
          ...(item.notes ? { notes: item.notes } : {}),
          total: computeItemTotal(item),
        }
      })

      const factExpenses = expenses.map((expense) => ({
        description: expense.description,
        amount: expense.amount,
        ...(expense.serviceItemId ? { serviceItemId: itemIds.get(expense.serviceItemId) } : {}),
        ...(expense.category ? { category: expense.category } : {}),
        createdAt: new Date(),
      }))
      const factCredits = credits.map((credit) => ({
        description: credit.description,
        amount: credit.amount,
        createdAt: new Date(),
      }))

      const totals = computeFactTotals({ items, expenses, credits })

      const overlapsPerDay = await Promise.all(
        days.map(async (day) => {
          const filter = buildProviderOverlapFilter({
            tenantId: tenant._id!,
            providerId,
            date: new Date(day),
            startTime,
            endTime,
          })
          if (!filter) return []
          return ServiceFact.find(filter).select("_id startTime endTime").lean()
        })
      )

      const recurrenceId = recurrence ? new mongoose.Types.ObjectId() : undefined
      const locationSnapshot = buildLocationSnapshot(location)
      const providerSnapshot = buildProviderSnapshot(provider)
      const base = {
        tenantId: tenant._id!,
        createdBy: user.id,
        clientId,
        clientSnapshot: buildClientSnapshot(client),
        ...(locationId ? { locationId } : {}),
        ...(locationSnapshot ? { locationSnapshot } : {}),
        ...(locationNote ? { locationNote } : {}),
        ...(providerId ? { providerId } : {}),
        ...(providerSnapshot ? { providerSnapshot } : {}),
        startTime,
        endTime,
        status: "scheduled" as const,
        paymentStatus: "not_executed" as const,
        items: factItems,
        expenses: factExpenses,
        credits: factCredits,
        ...totals,
        ...(notes ? { notes } : {}),
        ...(recurrence
          ? {
              recurrenceId,
              recurrence: {
                frequency: recurrence.frequency,
                interval: recurrence.interval,
                ...(recurrence.until ? { until: new Date(recurrence.until) } : {}),
              },
            }
          : {}),
      }

      const created = await ServiceFact.insertMany(days.map((day) => ({ ...base, date: day })))
      const first = created[0]!

      await logAction({
        tenantId: tenant._id!,
        userId: user.id,
        action: "created",
        entity: "ServiceFact",
        entityId: first._id,
        newData: {
          date,
          startTime,
          endTime,
          clientId,
          providerId: providerId || null,
          totalToCharge: totals.totalToCharge,
          totalProviderPayment: totals.totalProviderPayment,
          ...(recurrence ? { recurrenceId, occurrences: created.length } : {}),
        },
      })

      const overlapping = created.flatMap((fact, index) => (overlapsPerDay[index]!.length > 0 ? [fact._id] : []))

      Promise.all(
        created.map((fact) =>
          dispatchWebhook(tenant._id?.toString() ?? '', "appointment.created", {
            appointmentId: fact._id.toString(),
            date: fact.date,
          })
        )
      ).catch(console.error)

      return NextResponse.json(
        {
          ...first.toObject(),
          overlapWarning: overlapping.length > 0,
          overlappingFactIds: recurrence ? overlapping : overlapsPerDay[0]!.map((o) => o._id),
          ...(recurrence
            ? {
                recurrenceId,
                occurrencesCreated: created.length,
                occurrences: created.map((fact) => ({ _id: fact._id, date: fact.date })),
              }
            : {}),
        },
        { status: 201 }
      )
    } catch (error) {
      console.error("Error creating service fact:", error)
      return NextResponse.json({ error: "Failed to create service fact" }, { status: 500 })
    }
  })
}
