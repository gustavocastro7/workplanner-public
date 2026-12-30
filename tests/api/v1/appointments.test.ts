import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockFactModel = {
  find: vi.fn(),
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  create: vi.fn(),
  countDocuments: vi.fn(),
}
const mockDispatchWebhook = vi.fn().mockResolvedValue(undefined)
const mockServiceModel = { findOne: vi.fn() }
const mockClientModel = { findOne: vi.fn() }
const mockProviderModel = { findOne: vi.fn() }
const mockLocationModel = { findOne: vi.fn() }

vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))
vi.mock("@/middleware/api-key", () => ({
  withApiKey: (req: unknown, handler: (req: unknown, tenant: unknown, ctx: unknown) => unknown) =>
    handler(req, FAKE_TENANT, { keyId: "k1", tenantId: FAKE_TENANT._id }),
}))
vi.mock("@/models/ServiceFact", () => ({ default: mockFactModel }))
vi.mock("@/lib/webhooks", () => ({ dispatchWebhook: mockDispatchWebhook }))
vi.mock("@/models/Service", () => ({ default: mockServiceModel }))
vi.mock("@/models/Client", () => ({ default: mockClientModel }))
vi.mock("@/models/Provider", () => ({ Provider: mockProviderModel }))
vi.mock("@/models/Location", () => ({ default: mockLocationModel }))

const v1AppointmentsModule = await import("@/app/api/v1/appointments/route")
const v1AppointmentsByIdModule = await import("@/app/api/v1/appointments/[id]/route")

const SERVICE = { _id: "svc-1", name: "Cleaning", category: "cleaning", requiresLocation: true }

beforeEach(() => {
  vi.clearAllMocks()
  mockServiceModel.findOne.mockReturnValue(mockQuery(SERVICE))
  mockClientModel.findOne.mockReturnValue(mockQuery({ _id: "client-1", name: "Acme" }))
  mockProviderModel.findOne.mockReturnValue(mockQuery({ _id: "prov-1", name: "Ana" }))
  mockLocationModel.findOne.mockReturnValue(mockQuery({ _id: "loc-1", name: "HQ" }))
})

const baseItem = {
  _id: "item-1",
  serviceId: "svc-1",
  serviceSnapshot: { name: "Cleaning", category: "cleaning" },
  quantity: 1,
  unitPrice: 200,
  discount: 0,
  total: 200,
  providerPayment: 120,
}

const baseAppointment = {
  _id: "apt-1",
  clientId: { _id: "client-1", name: "Acme" },
  locationId: { _id: "loc-1", name: "HQ" },
  providerId: null,
  items: [baseItem],
  expenses: [],
  credits: [],
  paymentStatus: "not_executed",
  totalToCharge: 200,
  totalProviderPayment: 120,
  date: new Date("2026-03-10T12:00:00Z"),
  startTime: "09:00",
  endTime: "11:00",
  status: "scheduled",
  notes: undefined,
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
}

describe("GET /api/v1/appointments", () => {
  it("returns paginated list with total", async () => {
    mockFactModel.find.mockReturnValue(mockQuery([baseAppointment]))
    mockFactModel.countDocuments.mockResolvedValue(1)

    const { GET } = v1AppointmentsModule
    const response = await GET(jsonRequest("http://localhost/api/v1/appointments?limit=5&offset=10", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.total).toBe(1)
    expect(body.limit).toBe(5)
    expect(body.offset).toBe(10)
    expect(body.appointments).toHaveLength(1)
    expect(body.appointments[0].profit).toBe(80)
  })

  it("keeps the legacy appointment shape for external clients", async () => {
    mockFactModel.find.mockReturnValue(mockQuery([baseAppointment]))
    mockFactModel.countDocuments.mockResolvedValue(1)

    const { GET } = v1AppointmentsModule
    const response = await GET(jsonRequest("http://localhost/api/v1/appointments", undefined, "GET"))
    const body = await response.json()

    expect(body.appointments[0]).toMatchObject({
      serviceId: "svc-1",
      serviceName: "Cleaning",
      clientCharge: 200,
      providerPayment: 120,
    })
    for (const key of ["items", "expenses", "credits", "paymentStatus", "totalToCharge"]) {
      expect(body.appointments[0]).not.toHaveProperty(key)
    }
  })

  it("applies status and provider filters to the tenant-scoped query", async () => {
    mockFactModel.find.mockReturnValue(mockQuery([]))
    mockFactModel.countDocuments.mockResolvedValue(0)

    const { GET } = v1AppointmentsModule
    await GET(
      jsonRequest("http://localhost/api/v1/appointments?status=executed&providerId=prov-9&serviceId=svc-3", undefined, "GET")
    )

    const query = mockFactModel.find.mock.calls[0][0]
    expect(query.tenantId).toBe("tenant-1")
    expect(query.status).toBe("executed")
    expect(query.providerId).toBe("prov-9")
    expect(query["items.serviceId"]).toBe("svc-3")
    expect(query.serviceId).toBeUndefined()
  })

  it("rejects invalid pagination params", async () => {
    const { GET } = v1AppointmentsModule
    const response = await GET(jsonRequest("http://localhost/api/v1/appointments?limit=9999", undefined, "GET"))

    expect(response.status).toBe(400)
  })

  it("cannot see other tenants appointments", async () => {
    mockFactModel.find.mockReturnValue(mockQuery([]))
    mockFactModel.countDocuments.mockResolvedValue(0)

    const { GET } = v1AppointmentsModule
    await GET(jsonRequest("http://localhost/api/v1/appointments", undefined, "GET"))

    expect(mockFactModel.find.mock.calls[0][0].tenantId).toBe("tenant-1")
    expect(mockFactModel.countDocuments.mock.calls[0][0].tenantId).toBe("tenant-1")
  })
})

describe("POST /api/v1/appointments", () => {
  const validBody = {
    clientId: "client-1",
    locationId: "loc-1",
    serviceId: "svc-1",
    date: "2026-03-10",
    startTime: "09:00",
    endTime: "11:00",
    clientCharge: 200,
    providerPayment: 120,
  }

  const post = (body: unknown) => v1AppointmentsModule.POST(jsonRequest("http://localhost/api/v1/appointments", body))

  it("creates a service fact with one item and returns 201", async () => {
    mockFactModel.create.mockResolvedValue({ _id: "apt-new", date: new Date("2026-03-10") })

    const response = await post(validBody)
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body._id).toBe("apt-new")
    expect(mockDispatchWebhook).toHaveBeenCalledWith("tenant-1", "appointment.created", expect.anything())

    const created = mockFactModel.create.mock.calls[0][0]
    expect(created).toMatchObject({
      tenantId: "tenant-1",
      status: "scheduled",
      paymentStatus: "not_executed",
      clientSnapshot: { _id: "client-1", name: "Acme" },
      locationSnapshot: { _id: "loc-1", name: "HQ" },
      subtotal: 200,
      totalToCharge: 200,
      totalProviderPayment: 120,
      profit: 80,
      expenses: [],
      credits: [],
    })
    expect(created.items).toHaveLength(1)
    expect(created.items[0]).toMatchObject({
      serviceId: "svc-1",
      serviceSnapshot: { name: "Cleaning", category: "cleaning" },
      quantity: 1,
      unitPrice: 200,
      discount: 0,
      total: 200,
      providerPayment: 120,
    })
    expect(created.items[0]._id).toBeDefined()
  })

  it("looks up master records with the tenant", async () => {
    mockFactModel.create.mockResolvedValue({ _id: "apt-new", date: new Date("2026-03-10") })

    await post({ ...validBody, providerId: "prov-1" })

    for (const model of [mockServiceModel, mockClientModel, mockProviderModel, mockLocationModel]) {
      expect(model.findOne).toHaveBeenCalledWith(expect.objectContaining({ tenantId: "tenant-1" }))
    }
  })

  it("rejects invalid body with 400", async () => {
    const response = await post({ clientId: "c1" })

    expect(response.status).toBe(400)
    expect(mockFactModel.create).not.toHaveBeenCalled()
  })

  it("rejects an unknown service, client, provider or location with 400", async () => {
    mockServiceModel.findOne.mockReturnValue(mockQuery(null))
    expect((await post(validBody)).status).toBe(400)

    mockServiceModel.findOne.mockReturnValue(mockQuery(SERVICE))
    mockClientModel.findOne.mockReturnValue(mockQuery(null))
    expect((await post(validBody)).status).toBe(400)

    mockClientModel.findOne.mockReturnValue(mockQuery({ _id: "client-1", name: "Acme" }))
    mockProviderModel.findOne.mockReturnValue(mockQuery(null))
    expect((await post({ ...validBody, providerId: "prov-1" })).status).toBe(400)

    mockProviderModel.findOne.mockReturnValue(mockQuery({ _id: "prov-1", name: "Ana" }))
    mockLocationModel.findOne.mockReturnValue(mockQuery(null))
    expect((await post(validBody)).status).toBe(400)

    expect(mockFactModel.create).not.toHaveBeenCalled()
  })

  it("rejects overlapping provider schedule with 409", async () => {
    mockFactModel.findOne.mockReturnValue(mockQuery({ _id: "existing" }))

    const response = await post({ ...validBody, providerId: "prov-1" })
    const body = await response.json()

    expect(response.status).toBe(409)
    expect(body.error).toMatch(/overlapping/i)
    expect(mockFactModel.findOne.mock.calls[0][0]).toMatchObject({ tenantId: "tenant-1", providerId: "prov-1" })
    expect(mockFactModel.create).not.toHaveBeenCalled()
  })

  it("creates an appointment without locationId when the service does not require one", async () => {
    mockServiceModel.findOne.mockReturnValue(mockQuery({ ...SERVICE, requiresLocation: false }))
    const { locationId, ...withoutLocation } = validBody
    mockFactModel.create.mockResolvedValue({ _id: "apt-new", date: new Date("2026-03-10") })

    const response = await post({ ...withoutLocation, locationNote: "Ask Ana on-site" })
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body._id).toBe("apt-new")
    const created = mockFactModel.create.mock.calls[0][0]
    expect(created.locationId).toBeUndefined()
    expect(created.locationNote).toBe("Ask Ana on-site")
  })

  it("rejects a missing locationId when the service requires one", async () => {
    const { locationId, ...withoutLocation } = validBody

    const response = await post(withoutLocation)

    expect(response.status).toBe(400)
    expect(mockFactModel.create).not.toHaveBeenCalled()
  })
})

describe("GET /api/v1/appointments/:id", () => {
  it("returns a single appointment mapped to the public shape", async () => {
    mockFactModel.findOne.mockReturnValue(mockQuery(baseAppointment))

    const { GET } = v1AppointmentsByIdModule
    const response = await GET(
      jsonRequest("http://localhost/api/v1/appointments/apt-1", undefined, "GET"),
      { params: Promise.resolve({ id: "apt-1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body._id).toBe("apt-1")
    expect(body.clientName).toBe("Acme")
    expect(body.serviceId).toBe("svc-1")
    expect(body.clientCharge).toBe(200)
    expect(body.providerPayment).toBe(120)
    expect(body.profit).toBe(80)
    expect(body.date).toBe("2026-03-10")
    expect(body.items).toBeUndefined()
    expect(mockFactModel.findOne.mock.calls[0][0].tenantId).toBe("tenant-1")
  })

  it("returns 404 when not found or owned by another tenant", async () => {
    mockFactModel.findOne.mockReturnValue(mockQuery(null))

    const { GET } = v1AppointmentsByIdModule
    const response = await GET(
      jsonRequest("http://localhost/api/v1/appointments/nope", undefined, "GET"),
      { params: Promise.resolve({ id: "nope" }) }
    )

    expect(response.status).toBe(404)
  })
})

describe("PUT /api/v1/appointments/:id", () => {
  const existingFact = {
    ...baseAppointment,
    clientId: "client-1",
    locationId: "loc-1",
    providerId: undefined,
  }
  const multiItemFact = { ...existingFact, items: [baseItem, { ...baseItem, _id: "item-2" }] }

  function mockExisting(fact: unknown) {
    mockFactModel.findOne.mockImplementation((q: { _id?: unknown }) =>
      mockQuery(typeof q._id === "string" && q._id === "apt-1" ? fact : null)
    )
  }

  const put = (body: unknown) =>
    v1AppointmentsByIdModule.PUT(jsonRequest("http://localhost/api/v1/appointments/apt-1", body, "PUT"), {
      params: Promise.resolve({ id: "apt-1" }),
    })

  it("updates fields within the same tenant", async () => {
    mockExisting(existingFact)
    mockFactModel.findOneAndUpdate.mockResolvedValue({ _id: "apt-1", status: "scheduled" })

    const response = await put({ notes: "updated" })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body._id).toBe("apt-1")
    const [filter, update] = mockFactModel.findOneAndUpdate.mock.calls[0]
    expect(filter).toEqual({ _id: "apt-1", tenantId: "tenant-1" })
    expect(update.$set.notes).toBe("updated")
    expect(update.$set.items).toBeUndefined()
  })

  it("rejects invalid body with 400", async () => {
    const response = await put({ clientCharge: -5 })

    expect(response.status).toBe(400)
  })

  it("returns 404 when the appointment does not exist", async () => {
    mockExisting(null)

    expect((await put({ notes: "x" })).status).toBe(404)
    expect(mockFactModel.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it("rejects clearing locationId via PUT when the current service requires one", async () => {
    mockExisting(existingFact)

    const response = await put({ locationId: "" })

    expect(response.status).toBe(400)
    expect(mockFactModel.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it("rejects an overlapping provider schedule excluding the fact itself", async () => {
    mockFactModel.findOne.mockImplementation((q: { _id?: unknown }) =>
      mockQuery(typeof q._id === "string" ? existingFact : { _id: "other" })
    )

    const response = await put({ providerId: "prov-1", startTime: "10:00" })

    expect(response.status).toBe(409)
    const overlapFilter = mockFactModel.findOne.mock.calls[1][0]
    expect(overlapFilter).toMatchObject({ tenantId: "tenant-1", providerId: "prov-1", _id: { $ne: "apt-1" } })
    expect(mockFactModel.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it("updates the single item when legacy price fields change", async () => {
    mockExisting(existingFact)
    mockFactModel.findOneAndUpdate.mockResolvedValue({ _id: "apt-1", status: "scheduled" })

    const response = await put({ clientCharge: 300, providerPayment: 150 })

    expect(response.status).toBe(200)
    const update = mockFactModel.findOneAndUpdate.mock.calls[0][1]
    expect(update.$set.items).toHaveLength(1)
    expect(update.$set.items[0]).toMatchObject({
      _id: "item-1",
      serviceId: "svc-1",
      serviceSnapshot: { name: "Cleaning", category: "cleaning" },
      unitPrice: 300,
      total: 300,
      providerPayment: 150,
    })
    expect(update.$set).toMatchObject({ subtotal: 300, totalToCharge: 300, totalProviderPayment: 150, profit: 150 })
  })

  it("re-snapshots the service when serviceId changes", async () => {
    mockExisting(existingFact)
    mockServiceModel.findOne.mockReturnValue(
      mockQuery({ _id: "svc-2", name: "Gardening", category: "garden", requiresLocation: true })
    )
    mockFactModel.findOneAndUpdate.mockResolvedValue({ _id: "apt-1", status: "scheduled" })

    const response = await put({ serviceId: "svc-2" })

    expect(response.status).toBe(200)
    const item = mockFactModel.findOneAndUpdate.mock.calls[0][1].$set.items[0]
    expect(item).toMatchObject({
      serviceId: "svc-2",
      serviceSnapshot: { name: "Gardening", category: "garden" },
      unitPrice: 200,
      providerPayment: 120,
    })
  })

  it("responds 409 when a legacy price field targets a multi-item appointment", async () => {
    mockExisting(multiItemFact)

    for (const field of [{ serviceId: "svc-2" }, { clientCharge: 10 }, { providerPayment: 5 }]) {
      const response = await put(field)
      const body = await response.json()
      expect(response.status).toBe(409)
      expect(body.error).toBe("This appointment has multiple services; edit it in the admin app")
    }
    expect(mockFactModel.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it("still updates non-price fields on a multi-item appointment", async () => {
    mockExisting(multiItemFact)
    mockFactModel.findOneAndUpdate.mockResolvedValue({ _id: "apt-1", status: "scheduled" })

    const response = await put({ notes: "ok" })

    expect(response.status).toBe(200)
  })

  describe("on an executed fact", () => {
    const executedFact = { ...existingFact, status: "executed", paymentStatus: "open", executedAt: new Date("2026-03-10") }

    it("rejects a changed clientCharge with 409 and writes nothing", async () => {
      mockExisting(executedFact)
      const response = await put({ clientCharge: 300 })
      expect(response.status).toBe(409)
      expect((await response.json()).error).toMatch(/after execution/i)
      expect(mockFactModel.findOneAndUpdate).not.toHaveBeenCalled()
    })

    it("rejects a changed providerPayment with 409", async () => {
      mockExisting(executedFact)
      expect((await put({ providerPayment: 99 })).status).toBe(409)
      expect(mockFactModel.findOneAndUpdate).not.toHaveBeenCalled()
    })

    it("rejects a different service with 409", async () => {
      mockExisting(executedFact)
      mockServiceModel.findOne.mockReturnValue(mockQuery({ ...SERVICE, _id: "svc-2" }))
      expect((await put({ serviceId: "svc-2" })).status).toBe(409)
      expect(mockFactModel.findOneAndUpdate).not.toHaveBeenCalled()
    })

    it("rejects a changed provider with 409", async () => {
      mockExisting(executedFact)
      expect((await put({ providerId: "prov-1" })).status).toBe(409)
      expect(mockFactModel.findOneAndUpdate).not.toHaveBeenCalled()
    })

    it("accepts identical price fields and other edits", async () => {
      mockExisting(executedFact)
      mockFactModel.findOneAndUpdate.mockResolvedValue({ _id: "apt-1", status: "executed" })
      const response = await put({ clientCharge: 200, providerPayment: 120, notes: "later note" })
      expect(response.status).toBe(200)
    })

    it("still allows editing non-price fields", async () => {
      mockExisting(executedFact)
      mockFactModel.findOneAndUpdate.mockResolvedValue({ _id: "apt-1", status: "executed" })
      expect((await put({ notes: "later note" })).status).toBe(200)
    })
  })

  it("ignores status in the body so execution cannot bypass the ledger", async () => {
    mockExisting(existingFact)
    mockFactModel.findOneAndUpdate.mockResolvedValue({ _id: "apt-1", status: "scheduled" })

    await put({ status: "executed", notes: "x" })

    expect(mockFactModel.findOneAndUpdate.mock.calls[0][1].$set.status).toBeUndefined()
  })
})

describe("DELETE /api/v1/appointments/:id", () => {
  it("cancels instead of deleting", async () => {
    mockFactModel.findOneAndUpdate.mockResolvedValue({ _id: "apt-1", status: "canceled" })

    const { DELETE } = v1AppointmentsByIdModule
    const response = await DELETE(
      jsonRequest("http://localhost/api/v1/appointments/apt-1", undefined, "DELETE"),
      { params: Promise.resolve({ id: "apt-1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
    expect(mockFactModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1" }),
      expect.objectContaining({ status: "canceled" }),
      expect.anything()
    )
  })

  it("only cancels facts that were never executed", async () => {
    mockFactModel.findOneAndUpdate.mockResolvedValue({ _id: "apt-1", status: "canceled" })

    await v1AppointmentsByIdModule.DELETE(
      jsonRequest("http://localhost/api/v1/appointments/apt-1", undefined, "DELETE"),
      { params: Promise.resolve({ id: "apt-1" }) }
    )

    expect(mockFactModel.findOneAndUpdate.mock.calls[0][0]).toMatchObject({ tenantId: "tenant-1", executedAt: null })
  })

  it("returns 409 for a fact that was already executed", async () => {
    mockFactModel.findOneAndUpdate.mockResolvedValue(null)
    mockFactModel.findOne.mockReturnValue(mockQuery({ _id: "apt-1", executedAt: new Date() }))

    const response = await v1AppointmentsByIdModule.DELETE(
      jsonRequest("http://localhost/api/v1/appointments/apt-1", undefined, "DELETE"),
      { params: Promise.resolve({ id: "apt-1" }) }
    )

    expect(response.status).toBe(409)
    expect(mockFactModel.findOne.mock.calls[0][0]).toMatchObject({ _id: "apt-1", tenantId: "tenant-1" })
  })

  it("returns 404 for another tenant's appointment", async () => {
    mockFactModel.findOneAndUpdate.mockResolvedValue(null)
    mockFactModel.findOne.mockReturnValue(mockQuery(null))

    const { DELETE } = v1AppointmentsByIdModule
    const response = await DELETE(
      jsonRequest("http://localhost/api/v1/appointments/other-tenant-doc", undefined, "DELETE"),
      { params: Promise.resolve({ id: "other-tenant-doc" }) }
    )

    expect(response.status).toBe(404)
  })
})
