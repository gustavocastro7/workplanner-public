import { NextRequest, NextResponse } from "next/server"
import type mongoose from "mongoose"
import { withApiKey } from "@/middleware/api-key"
import ServiceFact, { type IServiceFactCredit, type IServiceFactExpense, type IServiceFactItem } from "@/models/ServiceFact"
import Service from "@/models/Service"
import Client from "@/models/Client"
import Location from "@/models/Location"
import { Provider } from "@/models/Provider"
import { AppointmentCreateSchema } from "@/types/api"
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

interface StoredFact {
  _id: mongoose.Types.ObjectId
  clientId?: mongoose.Types.ObjectId
  locationId?: mongoose.Types.ObjectId
  providerId?: mongoose.Types.ObjectId
  date: Date
  startTime: string
  endTime: string
  items: IServiceFactItem[]
  expenses: IServiceFactExpense[]
  credits: IServiceFactCredit[]
  executedAt?: Date
}

interface ServiceLookup {
  _id: mongoose.Types.ObjectId
  name: string
  category: string
  estimatedDuration?: number
  requiresLocation?: boolean
}

const LOCKED_AFTER_EXECUTION =
  "Price, service and provider cannot be changed after execution because the ledger was booked from them"

const MULTI_ITEM_ERROR = "This appointment has multiple services; edit it in the admin app"

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 })
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withApiKey(request, async (req, tenant, _apiKeyCtx) => {
    try {
      const fact = await ServiceFact.findOne({
        _id: id,
        tenantId: tenant._id,
      })
        .populate("clientId", "name")
        .populate("locationId", "name")
        .populate("providerId", "name")
        .lean()

      if (!fact) {
        return NextResponse.json({ error: "Appointment not found" }, { status: 404 })
      }

      return NextResponse.json(toLegacyAppointment(fact as unknown as LegacyFactInput))
    } catch (error) {
      console.error("Error fetching appointment:", error)
      return NextResponse.json({ error: "Failed to fetch appointment" }, { status: 500 })
    }
  })
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withApiKey(request, async (req, tenant, _apiKeyCtx) => {
    try {
      const body = await req.json()

      const validation = AppointmentCreateSchema.partial().safeParse(body)
      if (!validation.success) {
        return NextResponse.json(
          { error: "Validation error", details: validation.error.issues },
          { status: 400 }
        )
      }

      const data = validation.data

      const existing = (await ServiceFact.findOne({ _id: id, tenantId: tenant._id }).lean()) as StoredFact | null
      if (!existing) {
        return NextResponse.json({ error: "Appointment not found" }, { status: 404 })
      }

      const touchesPrice =
        data.serviceId !== undefined || data.clientCharge !== undefined || data.providerPayment !== undefined
      if (touchesPrice && existing.items.length !== 1) {
        return NextResponse.json({ error: MULTI_ITEM_ERROR }, { status: 409 })
      }
      const currentItem = existing.items[0]

      const date = data.date ? new Date(data.date) : existing.date
      const providerId = data.providerId !== undefined ? data.providerId : existing.providerId
      const startTime = data.startTime || existing.startTime
      const endTime = data.endTime || existing.endTime
      const effectiveLocationId = data.locationId !== undefined ? data.locationId : existing.locationId

      const itemServiceIds = data.serviceId
        ? [data.serviceId]
        : effectiveLocationId
          ? []
          : existing.items.map((item) => String(item.serviceId))
      const services = await Promise.all(
        itemServiceIds.map(
          (serviceId) =>
            Service.findOne({ _id: serviceId, tenantId: tenant._id }).lean() as Promise<ServiceLookup | null>
        )
      )
      if (services.some((service) => !service)) {
        return badRequest("Service not found")
      }
      if (!effectiveLocationId && services.some((service) => service!.requiresLocation !== false)) {
        return badRequest("locationId is required for this service")
      }

      if (providerId) {
        const overlapFilter = buildProviderOverlapFilter({
          tenantId: tenant._id,
          providerId,
          date,
          startTime,
          endTime,
          excludeId: existing._id,
        })
        const overlap = overlapFilter ? await ServiceFact.findOne(overlapFilter).lean() : null

        if (overlap) {
          return NextResponse.json(
            { error: "Provider has an overlapping appointment at this time" },
            { status: 409 }
          )
        }
      }

      const set: Record<string, unknown> = {}
      const unset: Record<string, ""> = {}

      if (data.clientId && data.clientId !== String(existing.clientId ?? "")) {
        const client = await Client.findOne({ _id: data.clientId, tenantId: tenant._id }).lean()
        if (!client) return badRequest("Client not found")
        set.clientId = data.clientId
        set.clientSnapshot = buildClientSnapshot(client)
      }

      if (data.locationId && data.locationId !== String(existing.locationId ?? "")) {
        const location = await Location.findOne({ _id: data.locationId, tenantId: tenant._id }).lean()
        if (!location) return badRequest("Location not found")
        set.locationId = data.locationId
        const locationSnapshot = buildLocationSnapshot(location)
        if (locationSnapshot) set.locationSnapshot = locationSnapshot
      }

      if (data.providerId !== undefined) {
        if (!data.providerId) {
          unset.providerId = ""
          unset.providerSnapshot = ""
        } else if (data.providerId !== String(existing.providerId ?? "")) {
          const provider = await Provider.findOne({ _id: data.providerId, tenantId: tenant._id }).lean()
          if (!provider) return badRequest("Provider not found")
          set.providerId = data.providerId
          set.providerSnapshot = buildProviderSnapshot(provider)
        }
      }

      if (data.date) set.date = date
      if (data.startTime) set.startTime = data.startTime
      if (data.endTime) set.endTime = data.endTime
      if (data.notes !== undefined) set.notes = data.notes
      if (data.locationNote !== undefined) set.locationNote = data.locationNote

      if (touchesPrice && currentItem) {
        const serviceChanged = data.serviceId !== undefined && data.serviceId !== String(currentItem.serviceId ?? "")
        const snapshot = serviceChanged ? buildItemSnapshot(services[0]!) : {}
        const unitPrice = data.clientCharge ?? currentItem.unitPrice
        const nextItem = {
          ...currentItem,
          ...snapshot,
          ...(data.clientCharge !== undefined ? { quantity: 1, discount: 0 } : {}),
          unitPrice,
          providerPayment: data.providerPayment ?? currentItem.providerPayment,
        }
        const item = { ...nextItem, total: computeItemTotal(nextItem) }
        set.items = [item]
        Object.assign(set, computeFactTotals({ items: [item], expenses: existing.expenses, credits: existing.credits }))
      }

      if (existing.executedAt) {
        const nextProvider = data.providerId !== undefined ? data.providerId || undefined : existing.providerId
        const providerChanged = (nextProvider ? String(nextProvider) : undefined) !== (existing.providerId ? String(existing.providerId) : undefined)
        const nextItems = set.items as Array<{ serviceId?: unknown; quantity: number; unitPrice: number; discount?: number; providerPayment: number }> | undefined
        const priceChanged =
          nextItems !== undefined &&
          currentItem !== undefined &&
          (String(nextItems[0]!.serviceId) !== String(currentItem.serviceId) ||
            nextItems[0]!.quantity !== currentItem.quantity ||
            nextItems[0]!.unitPrice !== currentItem.unitPrice ||
            (nextItems[0]!.discount ?? 0) !== (currentItem.discount ?? 0) ||
            nextItems[0]!.providerPayment !== currentItem.providerPayment)
        if (providerChanged || priceChanged) {
          return NextResponse.json({ error: LOCKED_AFTER_EXECUTION }, { status: 409 })
        }
      }

      const update: Record<string, unknown> = {}
      if (Object.keys(set).length > 0) update.$set = set
      if (Object.keys(unset).length > 0) update.$unset = unset

      const updated = await ServiceFact.findOneAndUpdate({ _id: id, tenantId: tenant._id }, update, { new: true })
      if (!updated) {
        return NextResponse.json({ error: "Appointment not found" }, { status: 404 })
      }

      dispatchWebhook(tenant._id.toString(), "appointment.updated", {
        appointmentId: updated._id.toString(),
        status: updated.status,
      }).catch(console.error)

      return NextResponse.json({ _id: updated._id.toString() })
    } catch (error) {
      console.error("Error updating appointment:", error)
      return NextResponse.json({ error: "Failed to update appointment" }, { status: 500 })
    }
  })
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  return withApiKey(request, async (_req, tenant, _apiKeyCtx) => {
    try {
      const updated = await ServiceFact.findOneAndUpdate(
        { _id: id, tenantId: tenant._id, executedAt: null },
        { status: "canceled" },
        { new: true }
      )

      if (!updated) {
        const existing = await ServiceFact.findOne({ _id: id, tenantId: tenant._id }).lean()
        if (existing) {
          return NextResponse.json({ error: "Executed appointments cannot be canceled" }, { status: 409 })
        }
        return NextResponse.json({ error: "Appointment not found" }, { status: 404 })
      }

      dispatchWebhook(tenant._id.toString(), "appointment.updated", {
        appointmentId: updated._id.toString(),
        status: updated.status,
      }).catch(console.error)

      return NextResponse.json({ success: true })
    } catch (error) {
      console.error("Error canceling appointment:", error)
      return NextResponse.json({ error: "Failed to cancel appointment" }, { status: 500 })
    }
  })
}
