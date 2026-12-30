import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"

const mockConnectDB = vi.fn()
const mockServiceFact = { aggregate: vi.fn(), countDocuments: vi.fn() }

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown) => unknown) => handler(req, FAKE_TENANT),
}))
vi.mock("@/models/ServiceFact", () => ({ default: mockServiceFact }))

const dashboardModule = await import("@/app/api/admin/dashboard/route")

beforeEach(() => {
  vi.clearAllMocks()
  mockServiceFact.countDocuments.mockResolvedValue(3)
})

describe("GET /api/admin/dashboard", () => {
  it("aggregates service facts with persisted totals and keeps the response shape", async () => {
    mockServiceFact.aggregate
      .mockResolvedValueOnce([{ _id: "scheduled", count: 2 }, { _id: "executed", count: 5 }])
      .mockResolvedValueOnce([{ _id: null, revenue: 900, costs: 300, profit: 450 }])
      .mockResolvedValueOnce([{ _id: { year: 2026, month: 9 }, revenue: 900 }])
      .mockResolvedValueOnce([{ _id: { year: 2026, month: 9 }, count: 7 }])
      .mockResolvedValueOnce([{ providerId: "p1", name: "Ana", count: 4 }])
      .mockResolvedValueOnce([{ clientId: "c1", name: "Bob", profit: 120 }])

    const response = await dashboardModule.GET(jsonRequest("http://localhost/api/admin/dashboard", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.counts).toMatchObject({ scheduled: 2, executed: 5, pending: 2, upcoming: 3 })
    expect(body.revenue).toBe(900)
    expect(body.costs).toBe(300)
    expect(body.profit).toBe(450)
    expect(body.monthlyRevenue).toEqual([{ year: 2026, month: 9, revenue: 900 }])
    expect(body.servicesPerMonth).toEqual([{ year: 2026, month: 9, count: 7 }])
    expect(body.mostActiveProviders).toHaveLength(1)
    expect(body.mostProfitableClients).toHaveLength(1)

    const pipelines = mockServiceFact.aggregate.mock.calls.map((c) => JSON.stringify(c[0]))
    for (const pipeline of pipelines) expect(pipeline).toContain(JSON.stringify(FAKE_TENANT._id))
    const joined = pipelines.join("")
    expect(joined).not.toContain("clientCharge")
    expect(joined).not.toContain('"$providerPayment"')
    expect(joined).not.toContain("$unwind\":\"$items")
    expect(pipelines[1]).toContain('"$totalToCharge"')
    expect(pipelines[1]).toContain('"$totalProviderPayment"')
    expect(pipelines[1]).toContain('"$profit"')
    expect(pipelines[2]).toContain('"$totalToCharge"')
    expect(pipelines[5]).toContain('"$profit"')
  })

  it("defaults revenue, costs and profit to zero when nothing was executed", async () => {
    mockServiceFact.aggregate.mockResolvedValue([])

    const response = await dashboardModule.GET(jsonRequest("http://localhost/api/admin/dashboard", undefined, "GET"))
    const body = await response.json()

    expect(body.revenue).toBe(0)
    expect(body.costs).toBe(0)
    expect(body.profit).toBe(0)
  })

  it("scopes the upcoming count to the tenant", async () => {
    mockServiceFact.aggregate.mockResolvedValue([])
    await dashboardModule.GET(jsonRequest("http://localhost/api/admin/dashboard", undefined, "GET"))
    expect(mockServiceFact.countDocuments).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: FAKE_TENANT._id, status: { $ne: "canceled" } })
    )
  })
})
