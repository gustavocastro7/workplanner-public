import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockFinancialModel = {
  find: vi.fn(),
  findOne: vi.fn(),
  countDocuments: vi.fn(),
  aggregate: vi.fn(),
}

vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))
vi.mock("@/middleware/api-key", () => ({
  withApiKey: (req: unknown, handler: (req: unknown, tenant: unknown, ctx: unknown) => unknown) =>
    handler(req, FAKE_TENANT, { keyId: "k1", tenantId: FAKE_TENANT._id }),
}))
vi.mock("@/models/FinancialAccount", () => ({ default: mockFinancialModel }))

const v1FinancialModule = await import("@/app/api/v1/financial/route")
const v1FinancialByIdModule = await import("@/app/api/v1/financial/[id]/route")

beforeEach(() => {
  vi.clearAllMocks()
})

const baseTransaction = {
  _id: "tx-1",
  type: "receivable",
  clientId: "client-1",
  providerId: null,
  amount: 500,
  status: "open",
  dueDate: new Date("2026-03-15T00:00:00Z"),
  paidAt: null,
  description: "Invoice #1",
  createdAt: new Date("2026-01-01T00:00:00Z"),
  updatedAt: new Date("2026-01-02T00:00:00Z"),
}

describe("GET /api/v1/financial", () => {
  it("returns paginated transactions with summary totals", async () => {
    mockFinancialModel.find.mockReturnValue(mockQuery([baseTransaction]))
    mockFinancialModel.countDocuments.mockResolvedValue(1)
    mockFinancialModel.aggregate.mockResolvedValue([
      { _id: "receivable", total: 500 },
      { _id: "payable", total: 200 },
    ])

    const { GET } = v1FinancialModule
    const response = await GET(jsonRequest("http://localhost/api/v1/financial?limit=10&offset=0", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.total).toBe(1)
    expect(body.limit).toBe(10)
    expect(body.transactions[0].dueDate).toBe("2026-03-15T00:00:00.000Z")
    expect(body.summary).toEqual({
      totalReceivable: 500,
      totalPayable: 200,
      totalOverdue: 0,
    })
    expect(mockFinancialModel.find.mock.calls[0][0].tenantId).toBe("tenant-1")
  })

  it("applies type and status filters", async () => {
    mockFinancialModel.find.mockReturnValue(mockQuery([]))
    mockFinancialModel.countDocuments.mockResolvedValue(0)
    mockFinancialModel.aggregate.mockResolvedValue([])

    const { GET } = v1FinancialModule
    await GET(jsonRequest("http://localhost/api/v1/financial?type=payable&status=open", undefined, "GET"))

    const query = mockFinancialModel.find.mock.calls[0][0]
    expect(query.type).toBe("payable")
    expect(query.status).toBe("open")

    const aggregateMatch = mockFinancialModel.aggregate.mock.calls[0][0][0].$match
    expect(aggregateMatch.type).toBe("payable")
    expect(aggregateMatch.tenantId).toBe("tenant-1")
  })

  it("applies due date range filter", async () => {
    mockFinancialModel.find.mockReturnValue(mockQuery([]))
    mockFinancialModel.countDocuments.mockResolvedValue(0)
    mockFinancialModel.aggregate.mockResolvedValue([])

    const { GET } = v1FinancialModule
    await GET(
      jsonRequest(
        "http://localhost/api/v1/financial?from=2026-01-01&to=2026-12-31",
        undefined,
        "GET"
      )
    )

    const query = mockFinancialModel.find.mock.calls[0][0]
    expect(query.dueDate.$gte).toEqual(new Date("2026-01-01"))
    expect(query.dueDate.$lte).toEqual(new Date("2026-12-31"))
  })

  it("rejects invalid pagination params with 400", async () => {
    const { GET } = v1FinancialModule
    const response = await GET(jsonRequest("http://localhost/api/v1/financial?limit=nope", undefined, "GET"))

    expect(response.status).toBe(400)
  })
})

describe("GET /api/v1/financial/:id", () => {
  it("returns the transaction mapped to public shape", async () => {
    mockFinancialModel.findOne.mockReturnValue(mockQuery(baseTransaction))

    const { GET } = v1FinancialByIdModule
    const response = await GET(
      jsonRequest("http://localhost/api/v1/financial/tx-1", undefined, "GET"),
      { params: Promise.resolve({ id: "tx-1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body._id).toBe("tx-1")
    expect(body.amount).toBe(500)
    expect(body.paidAt).toBeNull()
    expect(mockFinancialModel.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1" })
    )
  })

  it("returns 404 for another tenant's transaction", async () => {
    mockFinancialModel.findOne.mockReturnValue(mockQuery(null))

    const { GET } = v1FinancialByIdModule
    const response = await GET(
      jsonRequest("http://localhost/api/v1/financial/foreign", undefined, "GET"),
      { params: Promise.resolve({ id: "foreign" }) }
    )

    expect(response.status).toBe(404)
  })
})
