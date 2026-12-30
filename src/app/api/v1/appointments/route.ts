import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"
import { withApiKey } from "@/middleware/api-key"
import ServiceFact from "@/models/ServiceFact"
import Service from "@/models/Service"
import Client from "@/models/Client"
import Location from "@/models/Location"
import { Provider } from "@/models/Provider"
import { PaginationQuerySchema, AppointmentCreateSchema } from "@/types/api"
import { dispatchWebhook } from "@/lib/webhooks"
import { toLegacyAppointment, type LegacyFactInput } from "@/lib/service-fact/legacy"
import { computeFactTotals, computeItemTotal } from "@/lib/service-fact/totals"
import {
  buildClientSnapshot,
  buildItemSnapshot,
  buildLocationSnapshot,
  buildProviderSnapshot,
} from "@/lib/service-fact/snapshots"
import { buildProviderOverlapFilter } from "@/lib/service-fact/overlaps"

const LEGACY_SORT_FIELDS: Record<string, string> = {
  clientCharge: "totalToCharge",
  providerPayment: "totalProviderPayment",
  serviceId: "items.serviceId",
}

export async function GET(request: NextRequest) {
  return withApiKey(request, async (req, tenant, _apiKeyCtx) => {
    try {
      const url = new URL(req.url)

      const paginationParams = {
        limit: url.searchParams.get("limit") || undefined,
        offset: url.searchParams.get("offset") || undefined,
        sort: url.searchParams.get("sort") || undefined,
      }

      const pagination = PaginationQuerySchema.safeParse(paginationParams)
      if (!pagination.success) {
        return NextResponse.json(
          { error: "Invalid pagination parameters", details: pagination.error.issues },
          { status: 400 }
        )
      }

      const { limit, offset, sort } = pagination.data

      const query: Record<string, unknown> = { tenantId: tenant._id }

      const status = url.searchParams.get("status")
      if (status) query.status = status

      const clientId = url.searchParams.get("clientId")
      if (clientId) query.clientId = clientId

      const providerId = url.searchParams.get("providerId")
      if (providerId) query.providerId = providerId

      const serviceId = url.searchParams.get("serviceId")
      if (serviceId) query["items.serviceId"] = serviceId

      const from = url.searchParams.get("from")
      const to = url.searchParams.get("to")
      if (from || to) {
        const range: Record<string, Date> = {}
        if (from) range.$gte = new Date(from)
        if (to) range.$lte = new Date(to)
        query.date = range
      }

      let sortObj: Record<string, 1 | -1> = { createdAt: -1 }
      if (sort) {
        const isDesc = sort.startsWith("-")
        const field = isDesc ? sort.substring(1) : sort
        sortObj = { [LEGACY_SORT_FIELDS[field] ?? field]: isDesc ? -1 : 1 }
      }

      const [facts, total] = await Promise.all([
        ServiceFact.find(query)
          .sort(sortObj)
          .skip(offset)
          .limit(limit)
          .populate("clientId", "name")
          .populate("locationId", "name")
          .populate("providerId", "name")
          .lean(),
        ServiceFact.countDocuments(query),
      ])

      return NextResponse.json({
        appointments: (facts as unknown as LegacyFactInput[]).map(toLegacyAppointment),
        total,
        limit,
        offset,
      })
    } catch (error) {
      console.error("Error listing appointments:", error)
      return NextResponse.json({ error: "Failed to list appointments" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withApiKey(request, async (req, tenant, _apiKeyCtx) => {
    try {
      const body = await req.json()

      const validation = AppointmentCreateSchema.safeParse(body)
      if (!validation.success) {
        return NextResponse.json(
          { error: "Validation error", details: validation.error.issues },
          { status: 400 }
        )
      }

      const data = validation.data

      const service = await Service.findOne({ _id: data.serviceId, tenantId: tenant._id }).lean()
      if (!service) {
        return NextResponse.json({ error: "Service not found" }, { status: 400 })
      }
      if (service.requiresLocation !== false && !data.locationId) {
        return NextResponse.json({ error: "locationId is required for this service" }, { status: 400 })
      }

      const [client, provider, location] = await Promise.all([
        Client.findOne({ _id: data.clientId, tenantId: tenant._id }).lean(),
        data.providerId ? Provider.findOne({ _id: data.providerId, tenantId: tenant._id }).lean() : null,
        data.locationId ? Location.findOne({ _id: data.locationId, tenantId: tenant._id }).lean() : null,
      ])
      if (!client) return NextResponse.json({ error: "Client not found" }, { status: 400 })
      if (data.providerId && !provider) return NextResponse.json({ error: "Provider not found" }, { status: 400 })
      if (data.locationId && !location) return NextResponse.json({ error: "Location not found" }, { status: 400 })

      const date = new Date(data.date)

      const overlapFilter = buildProviderOverlapFilter({
        tenantId: tenant._id,
        providerId: data.providerId,
        date,
        startTime: data.startTime,
        endTime: data.endTime,
      })
      if (overlapFilter) {
        const overlap = await ServiceFact.findOne(overlapFilter).lean()
        if (overlap) {
          return NextResponse.json(
            { error: "Provider has an overlapping appointment at this time" },
            { status: 409 }
          )
        }
      }

      const item = {
        serviceId: data.serviceId,
        quantity: 1,
        unitPrice: data.clientCharge,
        discount: 0,
        providerPayment: data.providerPayment,
      }
      const locationSnapshot = buildLocationSnapshot(location)
      const providerSnapshot = buildProviderSnapshot(provider)

      const fact = await ServiceFact.create({
        tenantId: tenant._id,
        clientId: data.clientId,
        clientSnapshot: buildClientSnapshot(client),
        locationId: data.locationId || undefined,
        ...(locationSnapshot ? { locationSnapshot } : {}),
        locationNote: data.locationNote || undefined,
        providerId: data.providerId || undefined,
        ...(providerSnapshot ? { providerSnapshot } : {}),
        date,
        startTime: data.startTime,
        endTime: data.endTime,
        status: "scheduled",
        paymentStatus: "not_executed",
        items: [
          {
            _id: new mongoose.Types.ObjectId(),
            ...buildItemSnapshot(service),
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discount: item.discount,
            providerPayment: item.providerPayment,
            total: computeItemTotal(item),
          },
        ],
        expenses: [],
        credits: [],
        ...computeFactTotals({ items: [item], expenses: [], credits: [] }),
        notes: data.notes,
      })

      dispatchWebhook(tenant._id.toString(), "appointment.created", {
        appointmentId: fact._id.toString(),
        date: fact.date,
      }).catch(console.error)

      return NextResponse.json({ _id: fact._id.toString() }, { status: 201 })
    } catch (error) {
      console.error("Error creating appointment:", error)
      return NextResponse.json({ error: "Failed to create appointment" }, { status: 500 })
    }
  })
}
