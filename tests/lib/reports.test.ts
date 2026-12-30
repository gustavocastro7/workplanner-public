import { describe, it, expect, vi, beforeEach } from "vitest"

import { mockQuery } from "../helpers/mongoose"
import { toCSV } from "@/lib/export"

const mockServiceFact = { find: vi.fn(), aggregate: vi.fn() }
const mockProvider = { find: vi.fn() }
const mockClient = { find: vi.fn() }
const mockService = { find: vi.fn() }
const mockFinancialAccount = { aggregate: vi.fn() }

vi.mock("@/models/ServiceFact", () => ({ default: mockServiceFact }))
vi.mock("@/models/Provider", () => ({ Provider: mockProvider }))
vi.mock("@/models/Client", () => ({ default: mockClient }))
vi.mock("@/models/Service", () => ({ default: mockService }))
vi.mock("@/models/FinancialAccount", () => ({ default: mockFinancialAccount }))

const reportsModule = await import("@/lib/reports")
const exportModule = await import("@/lib/export")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("getAgendaReport", () => {
  it("flattens populated appointment fields into report rows", async () => {
    mockServiceFact.find.mockReturnValue(
      mockQuery([
        {
          date: new Date("2026-08-01"),
          startTime: "09:00",
          endTime: "10:00",
          clientSnapshot: { name: "Client A" },
          locationId: { name: "HQ" },
          items: [{ serviceSnapshot: { name: "Lawn" } }, { serviceSnapshot: { name: "Pool" } }],
          providerSnapshot: { name: "Provider A" },
          status: "executed",
        },
      ])
    )

    const { getAgendaReport } = reportsModule
    const rows = await getAgendaReport("tenant-1", {})

    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ client: "Client A", provider: "Provider A", status: "executed", service: "Lawn, Pool" })
  })

  it("falls back to the location note, then to a placeholder, when there is no linked location", async () => {
    mockServiceFact.find.mockReturnValue(
      mockQuery([
        {
          date: new Date("2026-08-01"),
          startTime: "09:00",
          endTime: "10:00",
          clientSnapshot: { name: "Client A" },
          locationId: null,
          locationNote: "Ask at the front desk",
          items: [],
          providerSnapshot: { name: "Provider A" },
          status: "scheduled",
        },
        {
          date: new Date("2026-08-02"),
          startTime: "09:00",
          endTime: "10:00",
          clientSnapshot: { name: "Client B" },
          locationId: null,
          locationNote: undefined,
          items: [],
          providerSnapshot: { name: "Provider A" },
          status: "scheduled",
        },
      ])
    )

    const { getAgendaReport } = reportsModule
    const rows = await getAgendaReport("tenant-1", {})

    expect(rows[0]!.location).toBe("Ask at the front desk")
    expect(rows[1]!.location).toBe("Local a combinar")
    expect(rows[1]!.service).toBe("")
  })

  it("prefers the location note over a linked location's name, per spec order", async () => {
    mockServiceFact.find.mockReturnValue(
      mockQuery([
        {
          date: new Date("2026-08-01"),
          startTime: "09:00",
          endTime: "10:00",
          clientSnapshot: { name: "Client A" },
          locationId: { name: "Combinar com Ana" },
          locationNote: "Ask at the front desk",
          items: [],
          providerSnapshot: { name: "Provider A" },
          status: "scheduled",
        },
      ])
    )

    const { getAgendaReport } = reportsModule
    const rows = await getAgendaReport("tenant-1", {})

    expect(rows[0]!.location).toBe("Ask at the front desk")
  })
})

describe("getCancellationFinancialReport (FR-035)", () => {
  it("splits canceled appointments with financial activity into three stakeholder sections", async () => {
    mockServiceFact.find.mockReturnValue(
      mockQuery([
        {
          date: new Date("2026-08-01"),
          clientSnapshot: { name: "Client A" },
          providerId: "p1",
          providerSnapshot: { name: "Provider A" },
          totalToCharge: 100,
          totalProviderPayment: 60,
          status: "canceled",
        },
      ])
    )

    const { getCancellationFinancialReport } = reportsModule
    const report = await getCancellationFinancialReport("tenant-1", {})

    expect(report.providerSection).toHaveLength(1)
    expect(report.ownerSection).toHaveLength(1)
    expect(report.adminClientSection).toHaveLength(1)
    expect(report.providerSection[0]).toMatchObject({ provider: "Provider A", amountOwed: "60.00" })
    expect(report.adminClientSection[0]).toMatchObject({ client: "Client A", amountCharged: "100.00" })
  })

  it("excludes canceled appointments with no financial activity", async () => {
    mockServiceFact.find.mockReturnValue(
      mockQuery([{ date: new Date(), clientSnapshot: {}, providerId: null, totalToCharge: 0, totalProviderPayment: 0, status: "canceled" }])
    )

    const { getCancellationFinancialReport } = reportsModule
    await getCancellationFinancialReport("tenant-1", {})

    const query = mockServiceFact.find.mock.calls[0][0]
    expect(query.$or).toEqual([{ totalToCharge: { $gt: 0 } }, { totalProviderPayment: { $gt: 0 } }])
  })
})

describe("financial and profit reports", () => {
  const fact = {
    date: new Date("2026-08-01"),
    clientSnapshot: { name: "Client A" },
    providerSnapshot: { name: "Provider A" },
    items: [{ serviceSnapshot: { name: "Lawn" } }],
    totalToCharge: 140,
    expensesTotal: 15,
    totalProviderPayment: 60,
    profit: 65,
  }

  it("getFinancialReport uses the persisted totals and exposes expenses", async () => {
    mockServiceFact.find.mockReturnValue(mockQuery([fact]))
    const rows = await reportsModule.getFinancialReport("tenant-1", {})

    expect(mockServiceFact.find.mock.calls[0][0]).toMatchObject({ tenantId: "tenant-1", status: "executed" })
    expect(rows[0]).toMatchObject({
      client: "Client A",
      provider: "Provider A",
      clientCharge: "140.00",
      expensesTotal: "15.00",
      providerPayment: "60.00",
      profit: "65.00",
    })
  })

  it("getProfitReport lists the service names from the fact items", async () => {
    mockServiceFact.find.mockReturnValue(mockQuery([fact]))
    const rows = await reportsModule.getProfitReport("tenant-1", {})

    expect(rows[0]).toMatchObject({ service: "Lawn", clientCharge: "140.00", expensesTotal: "15.00", profit: "65.00" })
  })

  it("shows the expenses column next to the provider payment in financial and profit columns", () => {
    for (const key of ["financial", "profit"]) {
      const keys = reportsModule.REPORT_COLUMNS[key]!.map((c) => c.key)
      expect(keys.indexOf("expensesTotal")).toBe(keys.indexOf("providerPayment") + 1)
    }
    expect(reportsModule.REPORT_COLUMNS.financial!.find((c) => c.key === "expensesTotal")!.label).toBe("Despesas")
  })
})

describe("aggregated reports", () => {
  it("getProvidersReport sums totalProviderPayment per fact", async () => {
    mockProvider.find.mockReturnValue(mockQuery([{ _id: { toString: () => "p1" }, name: "P", isActive: true }]))
    mockServiceFact.aggregate.mockResolvedValue([{ _id: { toString: () => "p1" }, count: 2, total: 120 }])
    const rows = await reportsModule.getProvidersReport("tenant-1")

    expect(mockServiceFact.aggregate.mock.calls[0][0][1].$group.total).toEqual({ $sum: "$totalProviderPayment" })
    expect(rows[0]).toMatchObject({ executedCount: 2, totalEarned: "120.00" })
  })

  it("getClientsReport sums totalToCharge per fact", async () => {
    mockClient.find.mockReturnValue(mockQuery([{ _id: { toString: () => "c1" }, name: "C", email: "c@x.com", status: "active" }]))
    mockServiceFact.aggregate.mockResolvedValue([{ _id: { toString: () => "c1" }, count: 1, total: 90 }])
    const rows = await reportsModule.getClientsReport("tenant-1")

    expect(mockServiceFact.aggregate.mock.calls[0][0][1].$group.total).toEqual({ $sum: "$totalToCharge" })
    expect(rows[0]).toMatchObject({ executedCount: 1, totalCharged: "90.00" })
  })

  it("getServicesReport unwinds items and groups by items.serviceId", async () => {
    mockService.find.mockReturnValue(mockQuery([{ _id: { toString: () => "s1" }, name: "Lawn", category: "garden" }]))
    mockServiceFact.aggregate.mockResolvedValue([{ _id: { toString: () => "s1" }, count: 3 }])
    const rows = await reportsModule.getServicesReport("tenant-1")

    const pipeline = mockServiceFact.aggregate.mock.calls[0][0]
    expect(pipeline[1]).toEqual({ $unwind: "$items" })
    expect(pipeline[2].$group._id).toBe("$items.serviceId")
    expect(rows[0]).toMatchObject({ name: "Lawn", appointmentCount: 3 })
  })
})

describe("toCSV", () => {
  it("escapes commas, quotes, and newlines", () => {
    const csv = toCSV(
      [{ key: "name", label: "Name" }],
      [{ name: 'Acme, "Inc"\nBrasil' }]
    )
    expect(csv).toBe('Name\n"Acme, ""Inc""\nBrasil"')
  })
})

describe("toExcelBuffer / toPDFBuffer", () => {
  it("produces a non-empty xlsx buffer", async () => {
    const { toExcelBuffer } = exportModule
    const buffer = await toExcelBuffer("Sheet1", [{ key: "name", label: "Name" }], [{ name: "Acme" }])
    expect(buffer.length).toBeGreaterThan(0)
    expect(buffer.subarray(0, 2).toString("hex")).toBe("504b") // ZIP/xlsx magic bytes
  })

  it("produces a non-empty pdf buffer", async () => {
    const { toPDFBuffer } = exportModule
    const buffer = await toPDFBuffer("Title", [{ key: "name", label: "Name" }], [{ name: "Acme" }])
    expect(buffer.length).toBeGreaterThan(0)
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-")
  })
})
