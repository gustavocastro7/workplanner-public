import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, FAKE_USER, jsonRequest } from "../../helpers/tenant"

const mockConnectDB = vi.fn()
const mockFinancialAccount = {
  aggregate: vi.fn(),
  findOne: vi.fn(),
  updateMany: vi.fn().mockResolvedValue({ modifiedCount: 0 }),
}
const mockLogAction = vi.fn().mockResolvedValue(undefined)

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_TENANT, FAKE_USER),
}))
vi.mock("@/models/FinancialAccount", () => ({ default: mockFinancialAccount }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))

const adminFinancialReceivablesModule = await import("@/app/api/admin/financial/receivables/route")
const adminFinancialAccountsByAccountIdTransactionsByTransactionIdModule = await import("@/app/api/admin/financial/accounts/[accountId]/transactions/[transactionId]/route")

beforeEach(() => {
  vi.clearAllMocks()
  mockFinancialAccount.updateMany.mockResolvedValue({ modifiedCount: 0 })
})

describe("GET /api/admin/financial/receivables", () => {
  it("marks overdue transactions before returning the list", async () => {
    mockFinancialAccount.aggregate.mockResolvedValue([{ _id: "t1", amount: 100, status: "open" }])

    const { GET } = adminFinancialReceivablesModule
    const response = await GET(jsonRequest("http://localhost/api/admin/financial/receivables", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.receivables).toHaveLength(1)
    expect(mockFinancialAccount.updateMany).toHaveBeenCalled()
  })
})

describe("PUT /api/admin/financial/accounts/[accountId]/transactions/[transactionId]", () => {
  it("settles an open transaction in full when no amount is given (backward compatible)", async () => {
    const transaction = { status: "open", amount: 100, amountPaid: 0, paidAt: undefined }
    const account = {
      balance: 250,
      transactions: { id: () => transaction },
      save: vi.fn().mockResolvedValue(undefined),
      toObject: () => ({ balance: 150 }),
    }
    mockFinancialAccount.findOne.mockResolvedValue(account)

    const { PUT } = adminFinancialAccountsByAccountIdTransactionsByTransactionIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/financial/accounts/acc1/transactions/t1", undefined, "PUT"),
      { params: Promise.resolve({ accountId: "acc1", transactionId: "t1" }) }
    )

    expect(response.status).toBe(200)
    expect(transaction.status).toBe("paid")
    expect(transaction.amountPaid).toBe(100)
    expect(account.balance).toBe(150)
    expect(account.save).toHaveBeenCalled()
  })

  it("FR-029: accepts a partial amount, leaving the transaction open with a reduced remaining balance", async () => {
    const transaction = { status: "open", amount: 100, amountPaid: 0, paidAt: undefined }
    const account = {
      balance: 250,
      transactions: { id: () => transaction },
      save: vi.fn().mockResolvedValue(undefined),
      toObject: () => ({}),
    }
    mockFinancialAccount.findOne.mockResolvedValue(account)

    const { PUT } = adminFinancialAccountsByAccountIdTransactionsByTransactionIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/financial/accounts/acc1/transactions/t1", { amount: 40 }, "PUT"),
      { params: Promise.resolve({ accountId: "acc1", transactionId: "t1" }) }
    )

    expect(response.status).toBe(200)
    expect(transaction.status).toBe("open")
    expect(transaction.amountPaid).toBe(40)
    expect(account.balance).toBe(210)
  })

  it("marks paid once cumulative partial payments cover the full amount", async () => {
    const transaction = { status: "open", amount: 100, amountPaid: 60, paidAt: undefined }
    const account = {
      balance: 100,
      transactions: { id: () => transaction },
      save: vi.fn().mockResolvedValue(undefined),
      toObject: () => ({}),
    }
    mockFinancialAccount.findOne.mockResolvedValue(account)

    const { PUT } = adminFinancialAccountsByAccountIdTransactionsByTransactionIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/financial/accounts/acc1/transactions/t1", { amount: 40 }, "PUT"),
      { params: Promise.resolve({ accountId: "acc1", transactionId: "t1" }) }
    )

    expect(response.status).toBe(200)
    expect(transaction.status).toBe("paid")
    expect(transaction.amountPaid).toBe(100)
  })

  it("rejects a partial amount greater than the remaining balance", async () => {
    const transaction = { status: "open", amount: 100, amountPaid: 60, paidAt: undefined }
    const account = { balance: 100, transactions: { id: () => transaction }, save: vi.fn() }
    mockFinancialAccount.findOne.mockResolvedValue(account)

    const { PUT } = adminFinancialAccountsByAccountIdTransactionsByTransactionIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/financial/accounts/acc1/transactions/t1", { amount: 41 }, "PUT"),
      { params: Promise.resolve({ accountId: "acc1", transactionId: "t1" }) }
    )

    expect(response.status).toBe(400)
    expect(account.save).not.toHaveBeenCalled()
  })

  it("rejects a zero or negative amount", async () => {
    const transaction = { status: "open", amount: 100, amountPaid: 0 }
    const account = { balance: 100, transactions: { id: () => transaction }, save: vi.fn() }
    mockFinancialAccount.findOne.mockResolvedValue(account)

    const { PUT } = adminFinancialAccountsByAccountIdTransactionsByTransactionIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/financial/accounts/acc1/transactions/t1", { amount: 0 }, "PUT"),
      { params: Promise.resolve({ accountId: "acc1", transactionId: "t1" }) }
    )

    expect(response.status).toBe(400)
    expect(account.save).not.toHaveBeenCalled()
  })

  it("rejects settling an already-paid transaction", async () => {
    const transaction = { status: "paid", amount: 100, amountPaid: 100 }
    const account = { balance: 150, transactions: { id: () => transaction }, save: vi.fn() }
    mockFinancialAccount.findOne.mockResolvedValue(account)

    const { PUT } = adminFinancialAccountsByAccountIdTransactionsByTransactionIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/financial/accounts/acc1/transactions/t1", undefined, "PUT"),
      { params: Promise.resolve({ accountId: "acc1", transactionId: "t1" }) }
    )

    expect(response.status).toBe(400)
    expect(account.save).not.toHaveBeenCalled()
  })

  it("returns 404 when the account does not exist in the tenant", async () => {
    mockFinancialAccount.findOne.mockResolvedValue(null)

    const { PUT } = adminFinancialAccountsByAccountIdTransactionsByTransactionIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/financial/accounts/missing/transactions/t1", undefined, "PUT"),
      { params: Promise.resolve({ accountId: "missing", transactionId: "t1" }) }
    )

    expect(response.status).toBe(404)
  })
})
