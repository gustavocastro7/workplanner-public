import { describe, it, expect, vi, beforeEach } from "vitest"
import mongoose from "mongoose"

const tenantId = new mongoose.Types.ObjectId()
const clientId = new mongoose.Types.ObjectId()
const serviceId = new mongoose.Types.ObjectId()
const providerId = new mongoose.Types.ObjectId()
const locationId = new mongoose.Types.ObjectId()

vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (...args: unknown[]) => unknown) =>
    handler(req, { _id: tenantId }, { id: "u1" }),
}))
vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))

const logAction = vi.fn()
vi.mock("@/lib/audit", () => ({ logAction: (...args: unknown[]) => logAction(...args) }))

const dispatchWebhook = vi.fn()
vi.mock("@/lib/webhooks", () => ({ dispatchWebhook: (...args: unknown[]) => dispatchWebhook(...args) }))

const insertMany = vi.fn()
const factFind = vi.fn()
vi.mock("@/models/ServiceFact", () => ({
  default: {
    insertMany: (...args: unknown[]) => insertMany(...args),
    find: (...args: unknown[]) => factFind(...args),
  },
}))

const clientFindOne = vi.fn()
const providerFindOne = vi.fn()
const locationFindOne = vi.fn()
const serviceFind = vi.fn()
vi.mock("@/models/Client", () => ({
  default: { findOne: (...args: unknown[]) => ({ lean: async () => clientFindOne(...args) }) },
}))
vi.mock("@/models/Provider", () => ({
  Provider: { findOne: (...args: unknown[]) => ({ lean: async () => providerFindOne(...args) }) },
}))
vi.mock("@/models/Location", () => ({
  default: { findOne: (...args: unknown[]) => ({ lean: async () => locationFindOne(...args) }) },
}))
vi.mock("@/models/Service", () => ({
  default: { find: (...args: unknown[]) => ({ lean: async () => serviceFind(...args) }) },
}))

const { GET, POST } = await import("@/app/api/admin/service-facts/route")

function postRequest(body: unknown) {
  return new Request("http://localhost/api/admin/service-facts", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }) as never
}

function overlapChain(result: unknown[]) {
  return { select: () => ({ lean: async () => result }) }
}

const validBody = {
  clientId: clientId.toString(),
  providerId: providerId.toString(),
  date: "2026-11-02",
  startTime: "09:00",
  endTime: "10:00",
  items: [{ serviceId: serviceId.toString(), quantity: 2, unitPrice: 50, discount: 10, providerPayment: 30 }],
  expenses: [],
  credits: [],
}

const service = { _id: serviceId, name: "Limpeza", category: "cleaning", requiresLocation: false }

describe("POST /api/admin/service-facts", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    insertMany.mockImplementation(async (docs: unknown[]) =>
      docs.map((d) => ({ ...(d as object), _id: new mongoose.Types.ObjectId(), toObject() { return this } }))
    )
    factFind.mockImplementation(() => overlapChain([]))
    clientFindOne.mockReturnValue({ _id: clientId, name: "Ana" })
    providerFindOne.mockReturnValue({ _id: providerId, name: "Bruno" })
    locationFindOne.mockReturnValue({ _id: locationId, name: "Casa", city: "Itajai" })
    serviceFind.mockReturnValue([service])
    dispatchWebhook.mockResolvedValue(undefined)
  })

  it("creates a fact with computed totals and paymentStatus not_executed", async () => {
    const res = await POST(postRequest(validBody))
    expect(res.status).toBe(201)
    const [docs] = insertMany.mock.calls[0]!
    expect(docs[0]).toMatchObject({
      subtotal: 90,
      discountTotal: 10,
      totalToCharge: 90,
      totalProviderPayment: 30,
      paymentStatus: "not_executed",
      status: "scheduled",
    })
    expect(docs[0].items[0].total).toBe(90)
  })

  it("records the creating user", async () => {
    await POST(postRequest(validBody))
    expect(insertMany.mock.calls[0]![0][0].createdBy).toBe("u1")
  })

  it("answers 400, not 500, for null elements and blank descriptions", async () => {
    for (const patch of [
      { items: [null] },
      { expenses: [null] },
      { credits: [null] },
      { expenses: [{ description: "", amount: 5 }] },
      { credits: [{ amount: 5 }] },
    ]) {
      const res = await POST(postRequest({ ...validBody, ...patch }))
      expect(res.status).toBe(400)
    }
    expect(insertMany).not.toHaveBeenCalled()
  })

  // [RF-1]
  it("rejects a fact without items", async () => {
    const res = await POST(postRequest({ ...validBody, items: [] }))
    expect(res.status).toBe(400)
    expect(insertMany).not.toHaveBeenCalled()
  })

  it("rejects credits above the subtotal with a 400", async () => {
    const res = await POST(postRequest({ ...validBody, credits: [{ description: "x", amount: 500 }] }))
    expect(res.status).toBe(400)
    expect(insertMany).not.toHaveBeenCalled()
  })

  it("snapshots the client, provider and service into the fact and persists the ids", async () => {
    await POST(postRequest(validBody))
    const [docs] = insertMany.mock.calls[0]!
    expect(docs[0].clientSnapshot).toMatchObject({ name: "Ana" })
    expect(docs[0].providerSnapshot).toMatchObject({ name: "Bruno" })
    expect(docs[0].items[0].serviceSnapshot).toMatchObject({ name: "Limpeza", category: "cleaning" })
    expect(docs[0].clientId.toString()).toBe(clientId.toString())
    expect(docs[0].tenantId).toBe(tenantId)
  })

  it("snapshots the location and persists locationId when provided", async () => {
    await POST(postRequest({ ...validBody, locationId: locationId.toString() }))
    const [docs] = insertMany.mock.calls[0]!
    expect(docs[0].locationSnapshot).toMatchObject({ name: "Casa" })
    expect(docs[0].locationId.toString()).toBe(locationId.toString())
  })

  // [RF-2]
  it("accepts a service without location when requiresLocation is false", async () => {
    const res = await POST(postRequest({ ...validBody, locationNote: "Quintal" }))
    expect(res.status).toBe(201)
    const [docs] = insertMany.mock.calls[0]!
    expect(docs[0].locationNote).toBe("Quintal")
    expect(docs[0]).not.toHaveProperty("locationId")
  })

  it("treats a service with no requiresLocation field as requiring a location", async () => {
    serviceFind.mockReturnValue([{ _id: serviceId, name: "Limpeza", category: "cleaning" }])
    const res = await POST(postRequest(validBody))
    expect(res.status).toBe(400)
    expect(insertMany).not.toHaveBeenCalled()
  })

  it("rejects a service that requires location when no locationId is given", async () => {
    serviceFind.mockReturnValue([{ ...service, requiresLocation: true }])
    const res = await POST(postRequest(validBody))
    expect(res.status).toBe(400)
    expect(insertMany).not.toHaveBeenCalled()
  })

  it("accepts a location note in place of a location when the service requires one", async () => {
    serviceFind.mockReturnValue([{ ...service, requiresLocation: true }])
    const res = await POST(postRequest({ ...validBody, locationNote: "Portão lateral" }))
    expect(res.status).toBe(201)
    expect(insertMany).toHaveBeenCalled()
  })

  it("rejects a service that requires location when neither location nor note is given", async () => {
    serviceFind.mockReturnValue([{ ...service, requiresLocation: true }])
    const res = await POST(postRequest({ ...validBody, locationNote: "" }))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: "locationId or locationNote is required for this service" })
    expect(insertMany).not.toHaveBeenCalled()
  })

  it("accepts no location and no note when the service does not require one", async () => {
    const res = await POST(postRequest(validBody))
    expect(res.status).toBe(201)
  })

  it("rejects an unknown client for this tenant", async () => {
    clientFindOne.mockReturnValue(null)
    const res = await POST(postRequest(validBody))
    expect(res.status).toBe(400)
    expect(insertMany).not.toHaveBeenCalled()
  })

  it("rejects an unknown service", async () => {
    serviceFind.mockReturnValue([])
    const res = await POST(postRequest(validBody))
    expect(res.status).toBe(400)
    expect(insertMany).not.toHaveBeenCalled()
  })

  it("scopes every lookup by tenantId", async () => {
    await POST(postRequest({ ...validBody, locationId: locationId.toString() }))
    expect(clientFindOne.mock.calls[0]![0]).toMatchObject({ tenantId })
    expect(providerFindOne.mock.calls[0]![0]).toMatchObject({ tenantId })
    expect(locationFindOne.mock.calls[0]![0]).toMatchObject({ tenantId })
    expect(serviceFind.mock.calls[0]![0]).toMatchObject({ tenantId })
  })

  it("scopes the overlap query by tenantId and provider", async () => {
    await POST(postRequest(validBody))
    expect(factFind).toHaveBeenCalledTimes(1)
    expect(factFind.mock.calls[0]![0]).toMatchObject({
      tenantId,
      status: { $ne: "canceled" },
      startTime: { $lt: "10:00" },
      endTime: { $gt: "09:00" },
    })
    expect(factFind.mock.calls[0]![0].providerId.toString()).toBe(providerId.toString())
  })

  it("does not run an overlap query for a fact without provider", async () => {
    const withoutProvider: Record<string, unknown> = { ...validBody }
    delete withoutProvider.providerId
    const res = await POST(postRequest(withoutProvider))
    expect(res.status).toBe(201)
    expect(factFind).not.toHaveBeenCalled()
    const body = await res.json()
    expect(body.overlapWarning).toBe(false)
  })

  it("reports overlapping facts of the provider", async () => {
    const existing = new mongoose.Types.ObjectId()
    factFind.mockImplementation(() => overlapChain([{ _id: existing }]))
    const res = await POST(postRequest(validBody))
    const body = await res.json()
    expect(body.overlapWarning).toBe(true)
    expect(body.overlappingFactIds).toEqual([existing.toString()])
  })

  it("rejects malformed times with a 400", async () => {
    for (const times of [{ startTime: "9:00" }, { endTime: "abc" }]) {
      const res = await POST(postRequest({ ...validBody, ...times }))
      expect(res.status).toBe(400)
      expect((await res.json()).error).toBe("startTime and endTime must be HH:MM")
    }
    expect(insertMany).not.toHaveBeenCalled()
  })

  it("rejects endTime not after startTime", async () => {
    const res = await POST(postRequest({ ...validBody, endTime: "09:00" }))
    expect(res.status).toBe(400)
  })

  it("expands a recurrence into one fact per occurrence sharing a recurrenceId", async () => {
    const res = await POST(
      postRequest({ ...validBody, recurrence: { frequency: "weekly", interval: 1, until: "2026-11-16" } })
    )
    expect(res.status).toBe(201)
    const [docs] = insertMany.mock.calls[0]!
    expect(docs).toHaveLength(3)
    expect(new Set(docs.map((d: { recurrenceId: unknown }) => String(d.recurrenceId))).size).toBe(1)
    expect(factFind).toHaveBeenCalledTimes(3)
    const body = await res.json()
    expect(body.occurrencesCreated).toBe(3)
    expect(logAction).toHaveBeenCalledTimes(1)
    expect(logAction.mock.calls[0]![0]).toMatchObject({ entity: "ServiceFact", action: "created" })
  })

  it("logs the creation against the acting user", async () => {
    await POST(postRequest(validBody))
    expect(logAction).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId, userId: "u1", action: "created", entity: "ServiceFact" })
    )
  })

  it("does not log a creation that failed validation", async () => {
    await POST(postRequest({ clientId: validBody.clientId }))
    expect(logAction).not.toHaveBeenCalled()
  })

  it("does not attach recurrence fields to a one-off fact", async () => {
    const res = await POST(postRequest(validBody))
    const [docs] = insertMany.mock.calls[0]!
    expect(docs[0]).not.toHaveProperty("recurrenceId")
    expect(docs[0]).not.toHaveProperty("recurrence")
    expect(await res.json()).not.toHaveProperty("occurrencesCreated")
  })

  it("rejects negative item prices and provider payments", async () => {
    for (const patch of [{ unitPrice: -5 }, { providerPayment: -1 }]) {
      const res = await POST(postRequest({ ...validBody, items: [{ ...validBody.items[0], ...patch }] }))
      expect(res.status).toBe(400)
    }
    expect(insertMany).not.toHaveBeenCalled()
  })

  it("expands a weekly series on the exact weekly dates", async () => {
    await POST(postRequest({ ...validBody, recurrence: { frequency: "weekly", interval: 1, until: "2026-11-23" } }))
    const [docs] = insertMany.mock.calls[0]!
    expect(docs.map((d: { date: string }) => d.date)).toEqual(["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23"])
  })

  it("gives every occurrence the same recurrence rule", async () => {
    await POST(postRequest({ ...validBody, recurrence: { frequency: "monthly", interval: 1, until: "2027-01-02" } }))
    const [docs] = insertMany.mock.calls[0]!
    expect(docs).toHaveLength(3)
    expect(docs[0].recurrence).toMatchObject({ frequency: "monthly", interval: 1 })
    expect(docs[2].recurrence).toMatchObject({ frequency: "monthly", interval: 1 })
  })

  it("logs a series once, recording how many occurrences it created", async () => {
    await POST(postRequest({ ...validBody, recurrence: { frequency: "weekly", interval: 1, until: "2026-11-23" } }))
    expect(logAction).toHaveBeenCalledTimes(1)
    expect(logAction.mock.calls[0]![0].newData).toMatchObject({ occurrences: 4 })
  })

  it("checks overlap per occurrence and reports which ones conflict", async () => {
    const existing = new mongoose.Types.ObjectId()
    factFind
      .mockImplementationOnce(() => overlapChain([]))
      .mockImplementationOnce(() => overlapChain([{ _id: existing }]))
      .mockImplementation(() => overlapChain([]))
    const res = await POST(postRequest({ ...validBody, recurrence: { frequency: "weekly", interval: 1, until: "2026-11-16" } }))
    const body = await res.json()
    expect(body.overlapWarning).toBe(true)
    expect(body.overlappingFactIds).toHaveLength(1)
    expect(body.overlappingFactIds[0]).toBe(body.occurrences[1]._id)
  })

  it("rejects an unsupported frequency without writing anything", async () => {
    const res = await POST(postRequest({ ...validBody, recurrence: { frequency: "daily", interval: 1 } }))
    expect(res.status).toBe(400)
    expect(insertMany).not.toHaveBeenCalled()
  })

  it("rejects an `until` that precedes the start date", async () => {
    const res = await POST(postRequest({ ...validBody, recurrence: { frequency: "weekly", interval: 1, until: "2026-10-01" } }))
    expect(res.status).toBe(400)
    expect(insertMany).not.toHaveBeenCalled()
  })

  it("caps an open-ended series at the twelve-month horizon", async () => {
    await POST(postRequest({ ...validBody, recurrence: { frequency: "monthly", interval: 1 } }))
    const [docs] = insertMany.mock.calls[0]!
    expect(docs).toHaveLength(13)
    expect(docs.at(-1).date).toBe("2027-11-02")
  })

  it("dispatches appointment.created without blocking the response", async () => {
    dispatchWebhook.mockReturnValue(new Promise(() => {}))
    const res = await POST(postRequest(validBody))
    expect(res.status).toBe(201)
    expect(dispatchWebhook).toHaveBeenCalledWith(
      tenantId.toString(),
      "appointment.created",
      expect.objectContaining({ appointmentId: expect.any(String) })
    )
  })
})

describe("GET /api/admin/service-facts", () => {
  it("filters by tenantId and maps serviceId to items.serviceId", async () => {
    const lean = vi.fn().mockResolvedValue([{ _id: "f1" }])
    const chain = { select: () => chain, populate: () => chain, sort: () => chain, lean }
    factFind.mockReturnValue(chain)
    const sid = new mongoose.Types.ObjectId().toString()
    const req = new Request(
      `http://localhost/api/admin/service-facts?serviceId=${sid}&status=scheduled&from=2026-11-01&to=2026-11-30`
    ) as never
    const res = await GET(req)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ facts: [{ _id: "f1" }] })
    const query = factFind.mock.calls.at(-1)![0]
    expect(query).toMatchObject({ tenantId, "items.serviceId": sid, status: "scheduled" })
    expect(query.date.$gte).toEqual(new Date("2026-11-01"))
    expect(query.date.$lte).toEqual(new Date("2026-11-30"))
  })
})
