import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"
import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import ServiceFact, {
  type IServiceFactCredit,
  type IServiceFactExpense,
  type IServiceFactItem,
  type ServiceFactPaymentStatus,
  type ServiceFactStatus,
} from "@/models/ServiceFact"
import { Provider } from "@/models/Provider"
import Location from "@/models/Location"
import Service from "@/models/Service"
import { executeServiceFact } from "@/lib/service-fact/execution"
import { logAction } from "@/lib/audit"
import { dispatchWebhook } from "@/lib/webhooks"
import { computeFactTotals, computeItemTotal } from "@/lib/service-fact/totals"
import { buildItemSnapshot, buildLocationSnapshot, buildProviderSnapshot } from "@/lib/service-fact/snapshots"
import { buildProviderOverlapFilter } from "@/lib/service-fact/overlaps"
import {
  isValidTimeOfDay,
  validateFactPayload,
  type FactCreditPayload,
  type FactExpensePayload,
  type FactItemPayload,
} from "@/lib/service-fact/validation"

type RouteContext = { params: Promise<{ id: string }> }

interface StoredFact {
  _id: mongoose.Types.ObjectId
  clientId?: mongoose.Types.ObjectId
  providerId?: mongoose.Types.ObjectId
  locationId?: mongoose.Types.ObjectId
  date: Date
  startTime: string
  endTime: string
  status: ServiceFactStatus
  paymentStatus: ServiceFactPaymentStatus
  items: IServiceFactItem[]
  expenses: IServiceFactExpense[]
  credits: IServiceFactCredit[]
  totalToCharge: number
  totalProviderPayment: number
  executedAt?: Date
}

interface ServiceLookup {
  _id: mongoose.Types.ObjectId
  name: string
  category: string
  estimatedDuration?: number
}

interface RawItem extends FactItemPayload {
  notes?: string
}

const STATUSES: ServiceFactStatus[] = ["scheduled", "confirmed", "in_execution", "executed", "canceled", "rescheduled"]
const PAYMENT_STATUSES: ServiceFactPaymentStatus[] = ["not_executed", "open", "partial", "paid"]

const LOCKED_AFTER_EXECUTION =
  "Items, credits and provider cannot be changed after execution because the ledger was booked from them"

const TIME_ERROR = "startTime and endTime must be HH:MM"

function badRequest(error: string) {
  return NextResponse.json({ error }, { status: 400 })
}

function notFound() {
  return NextResponse.json({ error: "Service fact not found" }, { status: 404 })
}

function isId(value: unknown): value is string {
  return typeof value === "string" && mongoose.isValidObjectId(value)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function toPayloadItem(item: IServiceFactItem): FactItemPayload {
  return {
    _id: String(item._id),
    serviceId: String(item.serviceId ?? ""),
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    ...(item.discount !== undefined ? { discount: item.discount } : {}),
    providerPayment: item.providerPayment,
  }
}

function sameItems(stored: IServiceFactItem[], next: IServiceFactItem[]): boolean {
  if (stored.length !== next.length) return false
  return stored.every((item, index) => {
    const other = next[index]!
    return (
      String(item._id) === String(other._id) &&
      String(item.serviceId) === String(other.serviceId) &&
      item.quantity === other.quantity &&
      item.unitPrice === other.unitPrice &&
      (item.discount ?? 0) === (other.discount ?? 0) &&
      item.providerPayment === other.providerPayment
    )
  })
}

function sameCredits(stored: IServiceFactCredit[], next: IServiceFactCredit[]): boolean {
  if (stored.length !== next.length) return false
  return stored.every(
    (credit, index) => credit.description === next[index]!.description && credit.amount === next[index]!.amount
  )
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      if (!isId(id)) return notFound()
      await connectDB()

      const fact = await ServiceFact.findOne({ _id: id, tenantId: tenant._id })
        .populate("clientId", "name")
        .populate("locationId", "name city state")
        .populate("providerId", "name")
        .lean()

      if (!fact) return notFound()
      return NextResponse.json(fact)
    } catch (error) {
      console.error("Error fetching service fact:", error)
      return NextResponse.json({ error: "Failed to fetch service fact" }, { status: 500 })
    }
  })
}

export async function PUT(request: NextRequest, { params }: RouteContext) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      if (!isId(id)) return notFound()
      await connectDB()

      const body: unknown = await req.json()
      if (!isRecord(body)) return badRequest("Invalid body")

      const current = (await ServiceFact.findOne({ _id: id, tenantId: tenant._id }).lean()) as StoredFact | null
      if (!current) return notFound()

      const set: Record<string, unknown> = {}
      const unset: Record<string, ""> = {}

      let nextStatus = current.status
      if (body.status !== undefined) {
        if (!STATUSES.includes(body.status as ServiceFactStatus)) {
          return badRequest(`status must be one of: ${STATUSES.join(", ")}`)
        }
        nextStatus = body.status as ServiceFactStatus
        set.status = nextStatus
      }
      if (body.paymentStatus !== undefined) {
        if (!PAYMENT_STATUSES.includes(body.paymentStatus as ServiceFactPaymentStatus)) {
          return badRequest(`paymentStatus must be one of: ${PAYMENT_STATUSES.join(", ")}`)
        }
        set.paymentStatus = body.paymentStatus
      }

      let nextDate = current.date
      if (body.date !== undefined) {
        if (typeof body.date !== "string") return badRequest("date is invalid")
        nextDate = new Date(body.date)
        if (Number.isNaN(nextDate.getTime())) return badRequest("date is invalid")
        set.date = nextDate
      }
      let nextStart = current.startTime
      let nextEnd = current.endTime
      if (body.startTime !== undefined) {
        if (typeof body.startTime !== "string" || !isValidTimeOfDay(body.startTime)) return badRequest(TIME_ERROR)
        nextStart = body.startTime
        set.startTime = nextStart
      }
      if (body.endTime !== undefined) {
        if (typeof body.endTime !== "string" || !isValidTimeOfDay(body.endTime)) return badRequest(TIME_ERROR)
        nextEnd = body.endTime
        set.endTime = nextEnd
      }
      if (nextEnd <= nextStart) return badRequest("endTime must be after startTime")

      let nextProviderId: string | undefined = current.providerId ? String(current.providerId) : undefined
      if (body.providerId !== undefined) {
        if (body.providerId === null || body.providerId === "") {
          nextProviderId = undefined
          unset.providerId = ""
          unset.providerSnapshot = ""
        } else {
          if (!isId(body.providerId)) return badRequest("Invalid id")
          if (body.providerId !== nextProviderId) {
            const provider = await Provider.findOne({ _id: body.providerId, tenantId: tenant._id! }).lean()
            if (!provider) return badRequest("Provider not found")
            set.providerId = body.providerId
            set.providerSnapshot = buildProviderSnapshot(provider)
          }
          nextProviderId = body.providerId
        }
      }

      if (body.locationId !== undefined) {
        if (body.locationId === null || body.locationId === "") {
          unset.locationId = ""
          unset.locationSnapshot = ""
        } else {
          if (!isId(body.locationId)) return badRequest("Invalid id")
          if (body.locationId !== String(current.locationId ?? "")) {
            const location = await Location.findOne({ _id: body.locationId, tenantId: tenant._id! }).lean()
            if (!location) return badRequest("Location not found")
            set.locationId = body.locationId
            const snapshot = buildLocationSnapshot(location)
            if (snapshot) set.locationSnapshot = snapshot
          }
        }
      }

      for (const field of ["locationNote", "notes", "executionNotes"] as const) {
        if (body[field] === undefined) continue
        if (body[field] !== null && typeof body[field] !== "string") return badRequest(`${field} must be a string`)
        if (body[field] === null || body[field] === "") unset[field] = ""
        else set[field] = body[field]
      }

      const itemsChanged = body.items !== undefined
      const expensesChanged = body.expenses !== undefined
      const creditsChanged = body.credits !== undefined
      let nextTotalToCharge = current.totalToCharge
      let nextTotalProviderPayment = current.totalProviderPayment

      if (itemsChanged || expensesChanged || creditsChanged) {
        let nextItems = current.items
        const itemIdMap = new Map<string, string>()

        if (itemsChanged) {
          if (!Array.isArray(body.items)) return badRequest("items must be an array")
          const rawItems = body.items as RawItem[]
          if (rawItems.some((item) => !isRecord(item) || !isId(item.serviceId))) {
            return badRequest("Each item requires a valid serviceId")
          }

          const currentItemById = new Map(current.items.map((item) => [String(item._id), item]))
          const needsLookup = [
            ...new Set(
              rawItems
                .filter((item) => {
                  const existing = item._id ? currentItemById.get(item._id) : undefined
                  return !existing || String(existing.serviceId) !== item.serviceId
                })
                .map((item) => item.serviceId)
            ),
          ]
          const services = await Promise.all(
            needsLookup.map(
              (serviceId) =>
                Service.findOne({ _id: serviceId, tenantId: tenant._id! }).lean() as Promise<ServiceLookup | null>
            )
          )
          const serviceById = new Map<string, ServiceLookup>()
          for (const service of services) {
            if (service) serviceById.set(String(service._id), service)
          }
          if (serviceById.size !== needsLookup.length) return badRequest("Service not found")

          nextItems = rawItems.map((item) => {
            const existing = item._id ? currentItemById.get(item._id) : undefined
            const _id = existing?._id ?? new mongoose.Types.ObjectId()
            if (item._id) itemIdMap.set(item._id, String(_id))
            const base =
              existing && String(existing.serviceId) === item.serviceId
                ? { serviceId: existing.serviceId, serviceSnapshot: existing.serviceSnapshot }
                : buildItemSnapshot(serviceById.get(item.serviceId)!)
            return {
              _id,
              ...base,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discount: item.discount ?? 0,
              providerPayment: item.providerPayment,
              ...(item.notes ? { notes: item.notes } : {}),
              total: computeItemTotal(item),
            } as IServiceFactItem
          })
        } else {
          for (const item of current.items) itemIdMap.set(String(item._id), String(item._id))
        }
        for (const item of nextItems) itemIdMap.set(String(item._id), String(item._id))

        let nextExpenses = current.expenses
        if (expensesChanged) {
          if (!Array.isArray(body.expenses)) return badRequest("expenses must be an array")
          const storedById = new Map(current.expenses.map((expense) => [String(expense._id), expense]))
          const rawExpenses = body.expenses as Array<FactExpensePayload & { _id?: string }>
          if (rawExpenses.some((expense) => !isRecord(expense) || typeof expense.description !== "string" || !expense.description)) {
            return badRequest("Each expense requires a description")
          }
          nextExpenses = rawExpenses.map((expense) => {
            const stored = expense._id ? storedById.get(expense._id) : undefined
            const serviceItemId = expense.serviceItemId
              ? (itemIdMap.get(expense.serviceItemId) ?? expense.serviceItemId)
              : undefined
            return {
              ...(stored?._id ? { _id: stored._id } : {}),
              description: expense.description,
              amount: expense.amount,
              ...(serviceItemId !== undefined ? { serviceItemId } : {}),
              ...(expense.category ? { category: expense.category } : {}),
              createdAt: stored?.createdAt ?? new Date(),
              ...(stored?.createdBy ? { createdBy: stored.createdBy } : {}),
            } as unknown as IServiceFactExpense
          })
        }

        let nextCredits = current.credits
        if (creditsChanged) {
          if (!Array.isArray(body.credits)) return badRequest("credits must be an array")
          const storedById = new Map(current.credits.map((credit) => [String(credit._id), credit]))
          const rawCredits = body.credits as Array<FactCreditPayload & { _id?: string }>
          if (rawCredits.some((credit) => !isRecord(credit) || typeof credit.description !== "string" || !credit.description)) {
            return badRequest("Each credit requires a description")
          }
          nextCredits = rawCredits.map((credit) => {
            const stored = credit._id ? storedById.get(credit._id) : undefined
            return {
              ...(stored?._id ? { _id: stored._id } : {}),
              description: credit.description,
              amount: credit.amount,
              createdAt: stored?.createdAt ?? new Date(),
              ...(stored?.createdBy ? { createdBy: stored.createdBy } : {}),
            } as IServiceFactCredit
          })
        }

        const payloadItems = nextItems.map(toPayloadItem)
        const payloadExpenses = nextExpenses.map((expense) => ({
          description: expense.description,
          amount: expense.amount,
          ...(expense.serviceItemId ? { serviceItemId: String(expense.serviceItemId) } : {}),
        }))
        const payloadCredits = nextCredits.map((credit) => ({ description: credit.description, amount: credit.amount }))

        const validation = validateFactPayload({ items: payloadItems, expenses: payloadExpenses, credits: payloadCredits })
        if (!validation.ok) return badRequest(validation.error)

        const totals = computeFactTotals({ items: payloadItems, expenses: payloadExpenses, credits: payloadCredits })
        nextTotalToCharge = totals.totalToCharge
        nextTotalProviderPayment = totals.totalProviderPayment

        if (itemsChanged) set.items = nextItems
        if (expensesChanged) {
          set.expenses = nextExpenses.map((expense) =>
            expense.serviceItemId
              ? { ...expense, serviceItemId: new mongoose.Types.ObjectId(String(expense.serviceItemId)) }
              : expense
          )
        }
        if (creditsChanged) set.credits = nextCredits
        Object.assign(set, totals)
      }

      const firstExecution = nextStatus === "executed" && !current.executedAt

      if (current.executedAt && nextStatus !== current.status) {
        return NextResponse.json({ error: LOCKED_AFTER_EXECUTION }, { status: 409 })
      }

      if (current.executedAt) {
        const providerChanged = nextProviderId !== (current.providerId ? String(current.providerId) : undefined)
        const itemsDiffer = itemsChanged && !sameItems(current.items, set.items as IServiceFactItem[])
        const creditsDiffer = creditsChanged && !sameCredits(current.credits, set.credits as IServiceFactCredit[])
        if (providerChanged || itemsDiffer || creditsDiffer) {
          return NextResponse.json({ error: LOCKED_AFTER_EXECUTION }, { status: 409 })
        }
      }

      if (body.paymentStatus !== undefined && !firstExecution) {
        const executed = Boolean(current.executedAt)
        if (executed && body.paymentStatus === "not_executed") {
          return badRequest("paymentStatus cannot be not_executed for an executed fact")
        }
        if (!executed && body.paymentStatus !== "not_executed") {
          return badRequest("paymentStatus must be not_executed until the fact is executed")
        }
      }

      const rescheduled =
        nextDate.getTime() !== current.date.getTime() ||
        nextStart !== current.startTime ||
        nextEnd !== current.endTime ||
        nextProviderId !== (current.providerId ? String(current.providerId) : undefined)
      let overlaps: Array<{ _id: unknown }> = []
      if (rescheduled && nextStatus !== "canceled") {
        const filter = buildProviderOverlapFilter({
          tenantId: tenant._id,
          providerId: nextProviderId,
          date: nextDate,
          startTime: nextStart,
          endTime: nextEnd,
          excludeId: current._id,
        })
        if (filter) overlaps = await ServiceFact.find(filter).select("_id startTime endTime").lean()
      }

      const nextProviderObjectId = nextProviderId ? new mongoose.Types.ObjectId(nextProviderId) : undefined
      const currentRecord = current as unknown as Record<string, unknown>
      const revertSet: Record<string, unknown> = {}
      const revertUnset: Record<string, ""> = {}
      for (const key of [...Object.keys(set), ...Object.keys(unset)]) {
        if (key === "status" || key === "paymentStatus" || key === "executedAt") continue
        const value = currentRecord[key]
        if (value === undefined) revertUnset[key] = ""
        else revertSet[key] = value
      }
      let updated
      let ledgerRecorded = false
      if (firstExecution) {
        const execution = await executeServiceFact({
          tenantId: tenant._id,
          fact: current,
          providerId: nextProviderObjectId,
          totals: { totalToCharge: nextTotalToCharge, totalProviderPayment: nextTotalProviderPayment },
          set,
          unset,
          revert: { set: revertSet, unset: revertUnset },
        })
        if (execution.outcome === "conflict") {
          return NextResponse.json({ error: "Service fact was already executed" }, { status: 409 })
        }
        if (execution.outcome === "ledger_failed") {
          return NextResponse.json({ error: "Failed to record the financial entries; execution was reverted" }, { status: 500 })
        }
        updated = execution.updated
        ledgerRecorded = execution.ledgerRecorded
      } else {
        updated = await ServiceFact.findOneAndUpdate(
          { _id: current._id, tenantId: tenant._id! },
          { ...(Object.keys(set).length > 0 ? { $set: set } : {}), ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}) },
          { new: true }
        )
        if (!updated) return notFound()
      }

      if (body.status !== undefined && nextStatus !== current.status) {
        await logAction({
          tenantId: tenant._id!,
          userId: user.id,
          action: "status_change",
          entity: "ServiceFact",
          entityId: current._id,
          oldData: { status: current.status },
          newData: { status: nextStatus },
        })
      }

      if (ledgerRecorded) {
        await logAction({
          tenantId: tenant._id!,
          userId: user.id,
          action: "financial_transaction",
          entity: "ServiceFact",
          entityId: current._id,
          newData: { clientCharge: nextTotalToCharge, providerPayment: nextTotalProviderPayment },
        })
      }

      dispatchWebhook(tenant._id.toString(), "appointment.updated", {
        appointmentId: id,
        status: nextStatus,
      }).catch(console.error)

      const result = updated.toObject()
      return NextResponse.json({
        ...result,
        overlapWarning: overlaps.length > 0,
        overlappingFactIds: overlaps.map((o) => o._id),
      })
    } catch (error) {
      console.error("Error updating service fact:", error)
      return NextResponse.json({ error: "Failed to update service fact" }, { status: 500 })
    }
  })
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      if (!isId(id)) return notFound()
      await connectDB()

      const fact = (await ServiceFact.findOne({ _id: id, tenantId: tenant._id! }).lean()) as StoredFact | null
      if (!fact) return notFound()
      if (fact.status === "executed" || fact.executedAt) {
        return NextResponse.json({ error: "executed facts cannot be deleted" }, { status: 409 })
      }

      const deletion = await ServiceFact.deleteOne({
        _id: fact._id,
        tenantId: tenant._id!,
        status: { $ne: "executed" },
        executedAt: null,
      })
      if (deletion.deletedCount === 0) {
        return NextResponse.json({ error: "executed facts cannot be deleted" }, { status: 409 })
      }

      await logAction({
        tenantId: tenant._id!,
        userId: user.id,
        action: "deleted",
        entity: "ServiceFact",
        entityId: fact._id,
        oldData: { status: fact.status, date: fact.date },
      })

      return NextResponse.json({ success: true })
    } catch (error) {
      console.error("Error deleting service fact:", error)
      return NextResponse.json({ error: "Failed to delete service fact" }, { status: 500 })
    }
  })
}
