import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockConnectDB = vi.fn()
const mockProvider = { findOne: vi.fn() }
const mockFact = { find: vi.fn(), findOne: vi.fn(), findOneAndUpdate: vi.fn() }
const mockLedger = vi.fn()
const FAKE_USER = { id: "user-1" }

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_TENANT, FAKE_USER),
}))
vi.mock("@/models/Provider", () => ({ Provider: mockProvider }))
vi.mock("@/models/ServiceFact", () => ({ default: mockFact }))
vi.mock("@/lib/ledger", () => ({ recordAppointmentExecution: mockLedger }))

const providerAppointmentsModule = await import("@/app/api/provider/appointments/route")
const providerAppointmentsByIdConfirmModule = await import("@/app/api/provider/appointments/[id]/confirm/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/provider/appointments", () => {
  it("returns 403 when the logged-in user has no linked provider profile", async () => {
    mockProvider.findOne.mockResolvedValue(null)

    const { GET } = providerAppointmentsModule
    const response = await GET(jsonRequest("http://localhost/api/provider/appointments?view=today", undefined, "GET"))

    expect(response.status).toBe(403)
    expect(mockFact.find).not.toHaveBeenCalled()
  })

  it("scopes service facts to the linked provider's own records", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "provider-1" })
    mockFact.find.mockReturnValue(mockQuery([{ _id: "a1" }]))

    const { GET } = providerAppointmentsModule
    const response = await GET(jsonRequest("http://localhost/api/provider/appointments?view=today", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.facts).toHaveLength(1)
    expect(mockFact.find).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: FAKE_TENANT._id, providerId: "provider-1" })
    )
  })

  it("shapes the response through the provider allowlist, dropping charge and margin", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "provider-1" })
    mockFact.find.mockReturnValue(
      mockQuery([
        {
          _id: "f1",
          tenantId: "tenant-1",
          clientId: "c1",
          date: "2026-11-02",
          startTime: "09:00",
          endTime: "10:00",
          status: "scheduled",
          items: [{ serviceSnapshot: { name: "Poda" }, quantity: 1, unitPrice: 100, total: 100, providerPayment: 40 }],
          totalToCharge: 100,
          profit: 60,
          expenses: [{ amount: 1 }],
          totalProviderPayment: 40,
        },
      ])
    )

    const { GET } = providerAppointmentsModule
    const response = await GET(jsonRequest("http://localhost/api/provider/appointments?view=today", undefined, "GET"))
    const raw = JSON.stringify(await response.json())

    for (const leaked of ["totalToCharge", "profit", "expenses", "unitPrice", "tenantId", "clientId", "providerPayment"]) {
      expect(raw).not.toContain(`"${leaked}"`)
    }
    expect(raw).toContain('"totalProviderPayment":40')
  })

  // D-010: at 00:30 UTC it is still the previous day in Sao Paulo. Deriving the
  // range from the server clock showed the provider tomorrow's agenda for the
  // last three hours of every day.
  describe("day range resolves against the tenant timezone", () => {
    const LATE_EVENING_IN_SAO_PAULO = new Date("2026-08-16T00:30:00.000Z")

    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(LATE_EVENING_IN_SAO_PAULO)
      mockProvider.findOne.mockResolvedValue({ _id: "provider-1" })
      mockFact.find.mockReturnValue(mockQuery([]))
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    async function rangeFor(tenant: unknown, view: string) {
      vi.resetModules()
      vi.doMock("@/middleware/tenant", () => ({
        withTenantIsolation: (req: unknown, handler: (req: unknown, t: unknown, u: unknown) => unknown) =>
          handler(req, tenant, FAKE_USER),
      }))
      const { GET } = await import("@/app/api/provider/appointments/route")
      await GET(jsonRequest(`http://localhost/api/provider/appointments?view=${view}`, undefined, "GET"))
      return mockFact.find.mock.calls.at(-1)?.[0].date as { $gte: Date; $lte: Date }
    }

    it("uses the tenant's current day, not the server's", async () => {
      const range = await rangeFor({ ...FAKE_TENANT, settings: { defaultTimezone: "America/Sao_Paulo" } }, "today")

      expect(range.$gte.toISOString()).toBe("2026-08-15T00:00:00.000Z")
      expect(range.$lte.toISOString()).toBe("2026-08-15T23:59:59.999Z")
    })

    it("follows a tenant configured for a different zone", async () => {
      const range = await rangeFor({ ...FAKE_TENANT, settings: { defaultTimezone: "UTC" } }, "today")

      expect(range.$gte.toISOString()).toBe("2026-08-16T00:00:00.000Z")
    })

    it("spans a full week from the tenant's today", async () => {
      const range = await rangeFor({ ...FAKE_TENANT, settings: { defaultTimezone: "America/Sao_Paulo" } }, "week")

      expect(range.$gte.toISOString()).toBe("2026-08-15T00:00:00.000Z")
      expect(range.$lte.toISOString()).toBe("2026-08-22T23:59:59.999Z")
    })
  })
})

describe("POST /api/provider/appointments/[id]/confirm", () => {
  const confirmParams = { params: Promise.resolve({ id: "a1" }) }

  function makeFact(overrides: Record<string, unknown> = {}) {
    return {
      _id: "a1",
      clientId: "client-1",
      providerId: "provider-1",
      status: "scheduled",
      paymentStatus: "not_executed",
      totalToCharge: 100,
      totalProviderPayment: 40,
      ...overrides,
    }
  }

  beforeEach(() => {
    mockProvider.findOne.mockResolvedValue({ _id: "provider-1" })
    mockLedger.mockResolvedValue({})
    mockFact.findOneAndUpdate.mockImplementation(async (_filter: unknown, update: { $set?: Record<string, unknown> }) => {
      const merged = { _id: "a1", ...update.$set }
      return { toObject: () => merged }
    })
  })

  it("executes the fact, opens payment and records the ledger from the fact totals", async () => {
    mockFact.findOne.mockResolvedValue(makeFact())

    const { POST } = providerAppointmentsByIdConfirmModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/a1/confirm", { executionNotes: "All good" }),
      confirmParams
    )

    expect(response.status).toBe(200)
    expect(mockFact.findOne).toHaveBeenCalledWith({ _id: "a1", tenantId: FAKE_TENANT._id })
    const [filter, update] = mockFact.findOneAndUpdate.mock.calls[0]!
    expect(filter).toEqual({ _id: "a1", tenantId: FAKE_TENANT._id, executedAt: null })
    expect(update.$set).toMatchObject({ status: "executed", paymentStatus: "open", executionNotes: "All good" })
    expect(update.$set.executedAt).toBeInstanceOf(Date)
    expect(mockLedger).toHaveBeenCalledTimes(1)
    expect(mockLedger).toHaveBeenCalledWith(FAKE_TENANT._id, {
      _id: "a1",
      clientId: "client-1",
      providerId: "provider-1",
      clientCharge: 100,
      providerPayment: 40,
      referenceType: "service_fact",
    })
  })

  it("does not record the ledger again when the fact is already executed", async () => {
    mockFact.findOne.mockResolvedValue(makeFact({ status: "executed", executedAt: new Date() }))

    const { POST } = providerAppointmentsByIdConfirmModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/a1/confirm", { executionNotes: "late note" }),
      confirmParams
    )

    expect(response.status).toBe(200)
    expect(mockLedger).not.toHaveBeenCalled()
    const [filter, update] = mockFact.findOneAndUpdate.mock.calls[0]!
    expect(filter).toEqual({ _id: "a1", tenantId: FAKE_TENANT._id })
    expect(update.$set).toEqual({ executionNotes: "late note" })
  })

  it("returns 409 and books nothing when a concurrent confirmation won", async () => {
    mockFact.findOne.mockResolvedValue(makeFact())
    mockFact.findOneAndUpdate.mockResolvedValue(null)

    const { POST } = providerAppointmentsByIdConfirmModule
    const response = await POST(jsonRequest("http://localhost/api/provider/appointments/a1/confirm", {}), confirmParams)

    expect(response.status).toBe(409)
    expect(mockLedger).not.toHaveBeenCalled()
  })

  it("reverts the execution and returns 500 when the ledger fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    mockFact.findOne.mockResolvedValue(makeFact())
    mockLedger.mockRejectedValue(new Error("ledger down"))

    const { POST } = providerAppointmentsByIdConfirmModule
    const response = await POST(jsonRequest("http://localhost/api/provider/appointments/a1/confirm", {}), confirmParams)

    expect(response.status).toBe(500)
    const revert = mockFact.findOneAndUpdate.mock.calls[1]!
    expect(revert[0]).toMatchObject({ _id: "a1", tenantId: FAKE_TENANT._id })
    expect(revert[1]).toEqual({
      $set: { status: "scheduled", paymentStatus: "not_executed" },
      $unset: { executedAt: "" },
    })
  })

  it("returns 409 and writes nothing when the fact is canceled", async () => {
    mockFact.findOne.mockResolvedValue(makeFact({ status: "canceled" }))

    const { POST } = providerAppointmentsByIdConfirmModule
    const response = await POST(jsonRequest("http://localhost/api/provider/appointments/a1/confirm", {}), confirmParams)

    expect(response.status).toBe(409)
    expect(mockFact.findOneAndUpdate).not.toHaveBeenCalled()
    expect(mockLedger).not.toHaveBeenCalled()
  })

  it("returns 409 and writes nothing when executedAt is set but the status was moved back", async () => {
    mockFact.findOne.mockResolvedValue(makeFact({ status: "scheduled", executedAt: new Date() }))

    const { POST } = providerAppointmentsByIdConfirmModule
    const response = await POST(jsonRequest("http://localhost/api/provider/appointments/a1/confirm", {}), confirmParams)

    expect(response.status).toBe(409)
    expect(mockFact.findOneAndUpdate).not.toHaveBeenCalled()
    expect(mockLedger).not.toHaveBeenCalled()
  })

  it("rejects confirming a fact assigned to a different provider", async () => {
    mockFact.findOne.mockResolvedValue(makeFact({ providerId: "someone-else" }))

    const { POST } = providerAppointmentsByIdConfirmModule
    const response = await POST(jsonRequest("http://localhost/api/provider/appointments/a1/confirm", {}), confirmParams)

    expect(response.status).toBe(403)
    expect(mockFact.findOneAndUpdate).not.toHaveBeenCalled()
    expect(mockLedger).not.toHaveBeenCalled()
  })

  it("rejects confirming an unassigned fact", async () => {
    mockFact.findOne.mockResolvedValue(makeFact({ providerId: undefined }))

    const { POST } = providerAppointmentsByIdConfirmModule
    const response = await POST(jsonRequest("http://localhost/api/provider/appointments/a1/confirm", {}), confirmParams)

    expect(response.status).toBe(403)
    expect(mockLedger).not.toHaveBeenCalled()
  })

  it("returns 404 when the fact does not exist", async () => {
    mockFact.findOne.mockResolvedValue(null)

    const { POST } = providerAppointmentsByIdConfirmModule
    const response = await POST(jsonRequest("http://localhost/api/provider/appointments/missing/confirm", {}), {
      params: Promise.resolve({ id: "missing" }),
    })

    expect(response.status).toBe(404)
  })
})
