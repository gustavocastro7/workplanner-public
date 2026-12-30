import { describe, it, expect, vi, beforeEach } from "vitest"
import mongoose from "mongoose"

const tenantId = new mongoose.Types.ObjectId()
const factId = new mongoose.Types.ObjectId()
const itemId = new mongoose.Types.ObjectId()
const serviceId = new mongoose.Types.ObjectId()
const clientId = new mongoose.Types.ObjectId()
const providerId = new mongoose.Types.ObjectId()
const otherProviderId = new mongoose.Types.ObjectId()

vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (...args: unknown[]) => unknown) =>
    handler(req, { _id: tenantId }, { id: "u1" }),
}))
vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))

const logAction = vi.fn()
vi.mock("@/lib/audit", () => ({ logAction: (...args: unknown[]) => logAction(...args) }))
const dispatchWebhook = vi.fn()
vi.mock("@/lib/webhooks", () => ({ dispatchWebhook: (...args: unknown[]) => dispatchWebhook(...args) }))

const ledger = vi.fn()
vi.mock("@/lib/ledger", () => ({ recordAppointmentExecution: (...args: unknown[]) => ledger(...args) }))

let stored: Record<string, unknown> | null
const factFindOne = vi.fn()
const factFindOneAndUpdate = vi.fn()
const factDeleteOne = vi.fn()
const factFind = vi.fn()
vi.mock("@/models/ServiceFact", () => ({
  default: {
    findOne: (...args: unknown[]) => {
      factFindOne(...args)
      return { lean: async () => stored, populate: () => ({ populate: () => ({ populate: () => ({ lean: async () => stored }) }) }) }
    },
    findOneAndUpdate: (...args: unknown[]) => factFindOneAndUpdate(...args),
    deleteOne: (...args: unknown[]) => factDeleteOne(...args),
    find: (...args: unknown[]) => factFind(...args),
  },
}))

const serviceFindOne = vi.fn()
vi.mock("@/models/Service", () => ({
  default: { findOne: (...args: unknown[]) => ({ lean: async () => serviceFindOne(...args) }) },
}))
const providerFindOne = vi.fn()
vi.mock("@/models/Provider", () => ({
  Provider: { findOne: (...args: unknown[]) => ({ lean: async () => providerFindOne(...args) }) },
}))
vi.mock("@/models/Location", () => ({
  default: { findOne: () => ({ lean: async () => null }) },
}))

const { GET, PUT, DELETE } = await import("@/app/api/admin/service-facts/[id]/route")

function putRequest(body: unknown) {
  return new Request(`http://localhost/api/admin/service-facts/${factId}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as never
}

function plainRequest(method: string) {
  return new Request(`http://localhost/api/admin/service-facts/${factId}`, { method }) as never
}

const params = { params: Promise.resolve({ id: factId.toString() }) }

function updatedDoc(): Record<string, unknown> {
  const call = factFindOneAndUpdate.mock.calls.at(-1)!
  return { ...(call[1] as { $set: Record<string, unknown> }).$set }
}

beforeEach(() => {
  vi.clearAllMocks()
  ledger.mockResolvedValue({})
  dispatchWebhook.mockResolvedValue(undefined)
  factFind.mockReturnValue({ select: () => ({ lean: async () => [] }) })
  factDeleteOne.mockResolvedValue({ deletedCount: 1 })
  serviceFindOne.mockResolvedValue({ _id: serviceId, name: "Poda", category: "gardening" })
  providerFindOne.mockResolvedValue({ _id: otherProviderId, name: "Caio" })
  factFindOneAndUpdate.mockImplementation(async (_filter: unknown, update: { $set?: Record<string, unknown>; $unset?: Record<string, ""> }) => {
    const merged: Record<string, unknown> = { ...stored, ...update.$set }
    for (const key of Object.keys(update.$unset ?? {})) delete merged[key]
    return { ...merged, toObject: () => merged }
  })
  stored = {
    _id: factId,
    tenantId,
    clientId,
    providerId,
    status: "scheduled",
    paymentStatus: "not_executed",
    date: new Date("2026-11-02"),
    startTime: "09:00",
    endTime: "10:00",
    items: [
      {
        _id: itemId,
        serviceId,
        serviceSnapshot: { name: "x", category: "y" },
        quantity: 1,
        unitPrice: 100,
        providerPayment: 40,
        total: 100,
      },
    ],
    expenses: [],
    credits: [],
    subtotal: 100,
    totalToCharge: 100,
    totalProviderPayment: 40,
  }
})

describe("GET /api/admin/service-facts/[id]", () => {
  it("returns the fact scoped by tenantId", async () => {
    const res = await GET(plainRequest("GET"), params)
    expect(res.status).toBe(200)
    expect(factFindOne.mock.calls[0]![0]).toMatchObject({ tenantId })
  })

  it("returns 404 when the fact does not exist for this tenant", async () => {
    stored = null
    const res = await GET(plainRequest("GET"), params)
    expect(res.status).toBe(404)
  })
})

describe("PUT /api/admin/service-facts/[id]", () => {
  it("returns 404 for a missing or foreign fact, looking it up with tenantId", async () => {
    stored = null
    const res = await PUT(putRequest({ notes: "x" }), params)
    expect(res.status).toBe(404)
    expect(factFindOne.mock.calls[0]![0]).toMatchObject({ tenantId })
    expect(factFindOneAndUpdate).not.toHaveBeenCalled()
  })

  // [RF-4]
  it("rejects an expense pointing to an item that is not in the fact", async () => {
    const res = await PUT(
      putRequest({ expenses: [{ description: "Produto", amount: 5, serviceItemId: new mongoose.Types.ObjectId().toString() }] }),
      params
    )
    expect(res.status).toBe(400)
    expect(factFindOneAndUpdate).not.toHaveBeenCalled()
  })

  it("accepts an expense pointing to an existing item", async () => {
    const res = await PUT(
      putRequest({ expenses: [{ description: "Produto", amount: 5, serviceItemId: itemId.toString() }] }),
      params
    )
    expect(res.status).toBe(200)
    expect(updatedDoc().expensesTotal).toBe(5)
  })

  it("revalidates stored expenses against the resulting items", async () => {
    stored!.expenses = [{ description: "Produto", amount: 5, serviceItemId: itemId, createdAt: new Date() }]
    const res = await PUT(
      putRequest({ items: [{ serviceId: serviceId.toString(), quantity: 1, unitPrice: 10, providerPayment: 1 }] }),
      params
    )
    expect(res.status).toBe(400)
  })

  it("remaps an expense that references a new item by its payload _id", async () => {
    const res = await PUT(
      putRequest({
        items: [{ _id: "temp-1".padEnd(24, "0"), serviceId: serviceId.toString(), quantity: 1, unitPrice: 10, providerPayment: 1 }],
        expenses: [{ description: "Produto", amount: 2, serviceItemId: "temp-1".padEnd(24, "0") }],
      }),
      params
    )
    expect(res.status).toBe(200)
    const doc = updatedDoc() as { items: Array<{ _id: mongoose.Types.ObjectId }>; expenses: Array<{ serviceItemId: mongoose.Types.ObjectId }> }
    expect(doc.expenses[0]!.serviceItemId.toString()).toBe(doc.items[0]!._id.toString())
  })

  it("recomputes totals when items change", async () => {
    await PUT(
      putRequest({ items: [{ _id: itemId.toString(), serviceId: serviceId.toString(), quantity: 3, unitPrice: 20, providerPayment: 10 }] }),
      params
    )
    const doc = updatedDoc()
    expect(doc.subtotal).toBe(60)
    expect(doc.totalToCharge).toBe(60)
    expect(doc.totalProviderPayment).toBe(10)
    expect(serviceFindOne).not.toHaveBeenCalled()
  })

  it("looks up a new service with tenantId and snapshots it", async () => {
    const newService = new mongoose.Types.ObjectId()
    serviceFindOne.mockResolvedValue({ _id: newService, name: "Poda", category: "gardening" })
    await PUT(putRequest({ items: [{ serviceId: newService.toString(), quantity: 1, unitPrice: 20, providerPayment: 5 }] }), params)
    expect(serviceFindOne.mock.calls[0]![0]).toMatchObject({ tenantId })
    const doc = updatedDoc() as { items: Array<{ serviceSnapshot: unknown }> }
    expect(doc.items[0]!.serviceSnapshot).toMatchObject({ name: "Poda", category: "gardening" })
  })

  it("rejects an unknown service with a 400", async () => {
    serviceFindOne.mockResolvedValue(null)
    const res = await PUT(
      putRequest({ items: [{ serviceId: new mongoose.Types.ObjectId().toString(), quantity: 1, unitPrice: 20, providerPayment: 5 }] }),
      params
    )
    expect(res.status).toBe(400)
  })

  it("marks executed with paymentStatus open and records the ledger once", async () => {
    const res = await PUT(putRequest({ status: "executed" }), params)
    expect(res.status).toBe(200)
    const doc = updatedDoc()
    expect(doc.paymentStatus).toBe("open")
    expect(doc.executedAt).toBeInstanceOf(Date)
    expect(ledger).toHaveBeenCalledTimes(1)
    expect(ledger.mock.calls[0]![0]).toBe(tenantId)
    expect(ledger.mock.calls[0]![1]).toMatchObject({
      _id: factId,
      clientId,
      providerId,
      clientCharge: 100,
      providerPayment: 40,
      referenceType: "service_fact",
    })
    expect(factFindOneAndUpdate.mock.calls[0]![0]).toMatchObject({ _id: factId, tenantId, executedAt: null })
  })

  it("charges the recomputed totals when items change in the executing request", async () => {
    await PUT(
      putRequest({
        status: "executed",
        items: [{ _id: itemId.toString(), serviceId: serviceId.toString(), quantity: 2, unitPrice: 50, providerPayment: 25 }],
      }),
      params
    )
    expect(ledger.mock.calls[0]![1]).toMatchObject({ clientCharge: 100, providerPayment: 25 })
  })

  it("does not create a second ledger entry when already executed", async () => {
    stored!.status = "executed"
    stored!.executedAt = new Date()
    const res = await PUT(putRequest({ status: "executed", notes: "ajuste" }), params)
    expect(res.status).toBe(200)
    expect(ledger).not.toHaveBeenCalled()
  })

  it("creates no ledger entry when executed with zero totals", async () => {
    stored!.items = [{ ...(stored!.items as object[])[0], unitPrice: 0, providerPayment: 0, total: 0 }]
    stored!.totalToCharge = 0
    stored!.totalProviderPayment = 0
    const res = await PUT(putRequest({ status: "executed" }), params)
    expect(res.status).toBe(200)
    expect(ledger).not.toHaveBeenCalled()
    expect(updatedDoc().paymentStatus).toBe("open")
  })

  it("returns 409 when a concurrent request already executed the fact", async () => {
    factFindOneAndUpdate.mockResolvedValue(null)
    const res = await PUT(putRequest({ status: "executed" }), params)
    expect(res.status).toBe(409)
    expect(ledger).not.toHaveBeenCalled()
  })

  // [RF-5 related]: a canceled fact must not create ledger entries
  it("does not record the ledger when canceled", async () => {
    const res = await PUT(putRequest({ status: "canceled" }), params)
    expect(res.status).toBe(200)
    expect(ledger).not.toHaveBeenCalled()
  })

  it("rejects an invalid status", async () => {
    const res = await PUT(putRequest({ status: "done" }), params)
    expect(res.status).toBe(400)
  })

  it("ignores tenantId and _id sent in the body", async () => {
    const foreign = new mongoose.Types.ObjectId()
    await PUT(putRequest({ notes: "x", tenantId: foreign.toString(), _id: foreign.toString() }), params)
    const call = factFindOneAndUpdate.mock.calls[0]!
    expect(call[0]).toMatchObject({ _id: factId, tenantId })
    expect(call[1].$set).not.toHaveProperty("tenantId")
    expect(call[1].$set).not.toHaveProperty("_id")
  })

  it("re-runs the overlap check excluding its own id when the provider changes", async () => {
    const other = new mongoose.Types.ObjectId()
    factFind.mockReturnValue({ select: () => ({ lean: async () => [{ _id: other }] }) })
    const res = await PUT(putRequest({ providerId: otherProviderId.toString() }), params)
    const body = await res.json()
    expect(body.overlapWarning).toBe(true)
    expect(body.overlappingFactIds).toEqual([other.toString()])
    const filter = factFind.mock.calls[0]![0]
    expect(filter).toMatchObject({ tenantId, _id: { $ne: factId } })
    expect(filter.providerId.toString()).toBe(otherProviderId.toString())
    expect(providerFindOne.mock.calls[0]![0]).toMatchObject({ tenantId })
  })

  it("re-runs the overlap check when date or time changes", async () => {
    await PUT(putRequest({ date: "2026-11-03", startTime: "10:00", endTime: "11:00" }), params)
    expect(factFind).toHaveBeenCalledTimes(1)
    expect(factFind.mock.calls[0]![0]).toMatchObject({ startTime: { $lt: "11:00" }, endTime: { $gt: "10:00" } })
  })

  it("does not run the overlap check when scheduling is untouched", async () => {
    const res = await PUT(putRequest({ notes: "x" }), params)
    expect(factFind).not.toHaveBeenCalled()
    expect((await res.json()).overlapWarning).toBe(false)
  })

  it("rejects malformed times with a 400", async () => {
    for (const body of [{ startTime: "9:00" }, { endTime: "abc" }, { startTime: "08:00", endTime: "24:00" }]) {
      const res = await PUT(putRequest(body), params)
      expect(res.status).toBe(400)
      expect((await res.json()).error).toBe("startTime and endTime must be HH:MM")
    }
    expect(factFindOneAndUpdate).not.toHaveBeenCalled()
  })

  it("books the ledger to the new provider when provider changes and executes in one PUT", async () => {
    await PUT(putRequest({ providerId: otherProviderId.toString(), status: "executed" }), params)
    expect(ledger).toHaveBeenCalledTimes(1)
    expect(String(ledger.mock.calls[0]![1].providerId)).toBe(otherProviderId.toString())
  })

  it("passes no provider to the ledger when the provider is cleared while executing", async () => {
    await PUT(putRequest({ providerId: null, status: "executed" }), params)
    expect(ledger).toHaveBeenCalledTimes(1)
    expect(ledger.mock.calls[0]![1].providerId).toBeUndefined()
  })

  it("compensates the execution and returns 500 when the ledger throws", async () => {
    ledger.mockRejectedValue(new Error("ledger down"))
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const res = await PUT(putRequest({ status: "executed" }), params)
    errorSpy.mockRestore()
    expect(res.status).toBe(500)
    expect((await res.json()).error).toEqual(expect.any(String))
    expect(factFindOneAndUpdate).toHaveBeenCalledTimes(2)
    const [firstFilter, firstUpdate] = factFindOneAndUpdate.mock.calls[0]!
    const setExecutedAt = firstUpdate.$set.executedAt
    const [filter, update] = factFindOneAndUpdate.mock.calls[1]!
    expect(filter).toEqual({ _id: factId, tenantId, executedAt: setExecutedAt })
    expect(firstFilter).toMatchObject({ executedAt: null })
    expect(update).toEqual({ $set: { status: "scheduled", paymentStatus: "not_executed" }, $unset: { executedAt: "" } })
    expect(dispatchWebhook).not.toHaveBeenCalled()
  })

  it("an executed-then-compensated fact runs the transition again on retry", async () => {
    ledger.mockRejectedValueOnce(new Error("ledger down"))
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    await PUT(putRequest({ status: "executed" }), params)
    errorSpy.mockRestore()
    const comp = factFindOneAndUpdate.mock.calls[1]![1]
    const restored: Record<string, unknown> = { ...stored, ...comp.$set }
    for (const key of Object.keys(comp.$unset)) delete restored[key]
    stored = restored
    ledger.mockResolvedValue({})
    const res = await PUT(putRequest({ status: "executed" }), params)
    expect(res.status).toBe(200)
    expect(ledger).toHaveBeenCalledTimes(2)
  })

  it("restores every field changed in the failed execution request, not only the status", async () => {
    ledger.mockRejectedValue(new Error("ledger down"))
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const res = await PUT(putRequest({ status: "executed", notes: "new note" }), params)
    errorSpy.mockRestore()
    expect(res.status).toBe(500)
    const revert = factFindOneAndUpdate.mock.calls[1]![1]
    expect(revert.$set).toMatchObject({ status: "scheduled", paymentStatus: "not_executed" })
    expect(revert.$unset).toMatchObject({ notes: "", executedAt: "" })
    expect(stored!.notes).toBeUndefined()
  })

  it("announces the update webhook only after the ledger succeeded", async () => {
    await PUT(putRequest({ status: "executed" }), params)
    expect(dispatchWebhook).toHaveBeenCalledTimes(1)
  })

  it("rejects an endTime not after the startTime", async () => {
    const res = await PUT(putRequest({ endTime: "08:00" }), params)
    expect(res.status).toBe(400)
  })
})

describe("PUT /api/admin/service-facts/[id] on an executed fact", () => {
  const sameItem = () => ({
    _id: itemId.toString(),
    serviceId: serviceId.toString(),
    quantity: 1,
    unitPrice: 100,
    providerPayment: 40,
  })

  beforeEach(() => {
    stored!.status = "executed"
    stored!.paymentStatus = "open"
    stored!.executedAt = new Date("2026-11-02")
  })

  it("accepts the identical items re-sent so other fields can be saved", async () => {
    const res = await PUT(putRequest({ items: [sameItem()], notes: "ok" }), params)
    expect(res.status).toBe(200)
    expect(ledger).not.toHaveBeenCalled()
  })

  it("rejects a changed unit price with 409 and writes nothing", async () => {
    const res = await PUT(putRequest({ items: [{ ...sameItem(), unitPrice: 120 }] }), params)
    expect(res.status).toBe(409)
    expect((await res.json()).error).toMatch(/after execution/i)
    expect(factFindOneAndUpdate).not.toHaveBeenCalled()
  })

  it("rejects a changed provider with 409", async () => {
    const res = await PUT(putRequest({ providerId: otherProviderId.toString() }), params)
    expect(res.status).toBe(409)
    expect(factFindOneAndUpdate).not.toHaveBeenCalled()
  })

  it("accepts the same provider re-sent", async () => {
    const res = await PUT(putRequest({ providerId: providerId.toString() }), params)
    expect(res.status).toBe(200)
  })

  it("rejects changed credits with 409", async () => {
    const res = await PUT(putRequest({ credits: [{ description: "bonus", amount: 10 }] }), params)
    expect(res.status).toBe(409)
    expect(factFindOneAndUpdate).not.toHaveBeenCalled()
  })

  it("accepts an expense edit", async () => {
    const res = await PUT(putRequest({ expenses: [{ description: "fuel", amount: 15 }] }), params)
    expect(res.status).toBe(200)
    expect(factFindOneAndUpdate).toHaveBeenCalledTimes(1)
  })

  it("guards a fact whose status was moved back but still has executedAt", async () => {
    stored!.status = "scheduled"
    const res = await PUT(putRequest({ items: [{ ...sameItem(), unitPrice: 120 }] }), params)
    expect(res.status).toBe(409)
  })

  it("leaves a never-executed fact unaffected", async () => {
    delete stored!.executedAt
    stored!.status = "scheduled"
    stored!.paymentStatus = "not_executed"
    const res = await PUT(
      putRequest({ items: [{ ...sameItem(), unitPrice: 120 }], providerId: otherProviderId.toString() }),
      params
    )
    expect(res.status).toBe(200)
  })

  it("rejects setting paymentStatus back to not_executed with a 400", async () => {
    const res = await PUT(putRequest({ paymentStatus: "not_executed" }), params)
    expect(res.status).toBe(400)
    expect(factFindOneAndUpdate).not.toHaveBeenCalled()
  })

  it("rejects moving an executed fact back to a non-executed status with 409", async () => {
    for (const status of ["scheduled", "confirmed", "in_execution", "canceled", "rescheduled"]) {
      const res = await PUT(putRequest({ status }), params)
      expect(res.status).toBe(409)
    }
    expect(factFindOneAndUpdate).not.toHaveBeenCalled()
    expect(ledger).not.toHaveBeenCalled()
  })

  it("accepts moving paymentStatus to partial or paid", async () => {
    expect((await PUT(putRequest({ paymentStatus: "partial" }), params)).status).toBe(200)
    expect((await PUT(putRequest({ paymentStatus: "paid" }), params)).status).toBe(200)
  })
})

describe("PUT /api/admin/service-facts/[id] paymentStatus invariant", () => {
  it("rejects open, partial or paid on a fact that was never executed", async () => {
    for (const paymentStatus of ["open", "partial", "paid"]) {
      const res = await PUT(putRequest({ paymentStatus }), params)
      expect(res.status).toBe(400)
    }
    expect(factFindOneAndUpdate).not.toHaveBeenCalled()
  })

  it("accepts not_executed on a never-executed fact", async () => {
    const res = await PUT(putRequest({ paymentStatus: "not_executed" }), params)
    expect(res.status).toBe(200)
  })

  it("forces open on first execution even if the body asks for something else", async () => {
    const res = await PUT(putRequest({ status: "executed", paymentStatus: "paid" }), params)
    expect(res.status).toBe(200)
    expect(updatedDoc().paymentStatus).toBe("open")
  })
})

describe("DELETE /api/admin/service-facts/[id]", () => {
  it("rejects deleting an executed fact with a 409", async () => {
    stored!.status = "executed"
    const res = await DELETE(plainRequest("DELETE"), params)
    expect(res.status).toBe(409)
    expect(factDeleteOne).not.toHaveBeenCalled()
  })

  it("rejects deleting a non-executed fact that already has an executedAt", async () => {
    stored!.status = "canceled"
    stored!.executedAt = new Date()
    const res = await DELETE(plainRequest("DELETE"), params)
    expect(res.status).toBe(409)
    expect(factDeleteOne).not.toHaveBeenCalled()
  })

  it("deletes a scheduled fact scoped by tenantId and guarded by executedAt", async () => {
    const res = await DELETE(plainRequest("DELETE"), params)
    expect(res.status).toBe(200)
    expect(factDeleteOne.mock.calls[0]![0]).toMatchObject({ _id: factId, tenantId, executedAt: null })
  })

  it("returns 409 and skips the audit entry when nothing was deleted", async () => {
    factDeleteOne.mockResolvedValue({ deletedCount: 0 })
    const res = await DELETE(plainRequest("DELETE"), params)
    expect(res.status).toBe(409)
    expect(logAction).not.toHaveBeenCalled()
  })

  it("returns 404 for a missing or foreign fact", async () => {
    stored = null
    const res = await DELETE(plainRequest("DELETE"), params)
    expect(res.status).toBe(404)
    expect(factDeleteOne).not.toHaveBeenCalled()
  })
})
