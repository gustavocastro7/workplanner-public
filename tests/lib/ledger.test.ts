import { describe, it, expect, vi, beforeEach } from "vitest"

const mockFinancialAccount = { findOneAndUpdate: vi.fn(), updateMany: vi.fn(), updateOne: vi.fn() }

vi.mock("@/models/FinancialAccount", () => ({ default: mockFinancialAccount }))

const ledgerModule = await import("@/lib/ledger")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("recordAppointmentExecution", () => {
  it("creates a client receivable and a provider payable when both are present", async () => {
    mockFinancialAccount.findOneAndUpdate
      .mockResolvedValueOnce({ _id: "client-account-1" })
      .mockResolvedValueOnce({ _id: "provider-account-1" })

    const { recordAppointmentExecution } = ledgerModule
    const result = await recordAppointmentExecution("tenant-1", {
      _id: "appt-1",
      clientId: "client-1",
      providerId: "provider-1",
      clientCharge: 100,
      providerPayment: 60,
    })

    expect(result.clientAccountId).toBe("client-account-1")
    expect(result.providerAccountId).toBe("provider-account-1")
    expect(mockFinancialAccount.findOneAndUpdate).toHaveBeenCalledTimes(2)

    const [clientQuery, clientUpdate] = mockFinancialAccount.findOneAndUpdate.mock.calls[0]
    expect(clientQuery).toEqual({ tenantId: "tenant-1", ownerId: "client-1", type: "client" })
    expect(clientUpdate.$inc).toEqual({ balance: 100 })
    expect(clientUpdate.$push.transactions).toMatchObject({ type: "debit", amount: 100, status: "open" })

    const [providerQuery, providerUpdate] = mockFinancialAccount.findOneAndUpdate.mock.calls[1]
    expect(providerQuery).toEqual({ tenantId: "tenant-1", ownerId: "provider-1", type: "provider" })
    expect(providerUpdate.$inc).toEqual({ balance: 60 })
  })

  it("skips the provider payable when no provider is assigned", async () => {
    mockFinancialAccount.findOneAndUpdate.mockResolvedValueOnce({ _id: "client-account-1" })

    const { recordAppointmentExecution } = ledgerModule
    const result = await recordAppointmentExecution("tenant-1", {
      _id: "appt-1",
      clientId: "client-1",
      providerId: undefined,
      clientCharge: 100,
      providerPayment: 0,
    })

    expect(result.providerAccountId).toBeUndefined()
    expect(mockFinancialAccount.findOneAndUpdate).toHaveBeenCalledTimes(1)
  })

  it("skips the client receivable when clientCharge is zero", async () => {
    const { recordAppointmentExecution } = ledgerModule
    const result = await recordAppointmentExecution("tenant-1", {
      _id: "appt-1",
      clientId: "client-1",
      providerId: "provider-1",
      clientCharge: 0,
      providerPayment: 0,
    })

    expect(result.clientAccountId).toBeUndefined()
    expect(mockFinancialAccount.findOneAndUpdate).not.toHaveBeenCalled()
  })
})

describe("recordAppointmentExecution referenceType", () => {
  it("tags ledger entries with referenceType service_fact when given", async () => {
    mockFinancialAccount.findOneAndUpdate.mockResolvedValue({ _id: "account-1" })

    await ledgerModule.recordAppointmentExecution("tenant-1", {
      _id: "fact-1",
      clientId: "client-1",
      providerId: "provider-1",
      clientCharge: 90,
      providerPayment: 50,
      referenceType: "service_fact",
    })

    for (const call of mockFinancialAccount.findOneAndUpdate.mock.calls) {
      const pushed = call[1].$push.transactions
      expect(pushed.referenceType).toBe("service_fact")
      expect(pushed.referenceId).toBe("fact-1")
    }
    expect(mockFinancialAccount.findOneAndUpdate).toHaveBeenCalledTimes(2)
  })

  it("defaults to service_fact and honors an explicit appointment tag", async () => {
    mockFinancialAccount.findOneAndUpdate.mockResolvedValue({ _id: "account-1" })

    await ledgerModule.recordAppointmentExecution("tenant-1", {
      _id: "x-1",
      clientId: "client-1",
      clientCharge: 10,
      providerPayment: 0,
    })
    await ledgerModule.recordAppointmentExecution("tenant-1", {
      _id: "x-2",
      clientId: "client-1",
      clientCharge: 10,
      providerPayment: 0,
      referenceType: "appointment",
    })

    expect(mockFinancialAccount.findOneAndUpdate.mock.calls[0]![1].$push.transactions.referenceType).toBe("service_fact")
    expect(mockFinancialAccount.findOneAndUpdate.mock.calls[1]![1].$push.transactions.referenceType).toBe("appointment")
  })
})

describe("recordAppointmentExecution compensation", () => {
  it("removes the client entry when the provider write fails", async () => {
    mockFinancialAccount.findOneAndUpdate
      .mockResolvedValueOnce({ _id: "client-account-1" })
      .mockRejectedValueOnce(new Error("provider write failed"))
    mockFinancialAccount.updateOne.mockResolvedValue({ modifiedCount: 1 })

    await expect(
      ledgerModule.recordAppointmentExecution("tenant-1", {
        _id: "fact-1",
        clientId: "client-1",
        providerId: "provider-1",
        clientCharge: 100,
        providerPayment: 60,
        referenceType: "service_fact",
      })
    ).rejects.toThrow("provider write failed")

    expect(mockFinancialAccount.updateOne).toHaveBeenCalledTimes(1)
    const [filter, update] = mockFinancialAccount.updateOne.mock.calls[0]!
    expect(filter).toEqual({ _id: "client-account-1" })
    expect(update.$inc).toEqual({ balance: -100 })
    expect(update.$pull.transactions._id).toBeDefined()
  })

  it("does not compensate when the client write itself fails", async () => {
    mockFinancialAccount.findOneAndUpdate.mockRejectedValueOnce(new Error("client write failed"))

    await expect(
      ledgerModule.recordAppointmentExecution("tenant-1", {
        _id: "fact-1",
        clientId: "client-1",
        clientCharge: 100,
        providerPayment: 0,
      })
    ).rejects.toThrow("client write failed")

    expect(mockFinancialAccount.updateOne).not.toHaveBeenCalled()
  })
})

describe("markOverdueTransactions", () => {
  it("flips open transactions past their due date to overdue", async () => {
    mockFinancialAccount.updateMany.mockResolvedValue({ modifiedCount: 2 })

    const { markOverdueTransactions } = ledgerModule
    await markOverdueTransactions("tenant-1")

    expect(mockFinancialAccount.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "tenant-1", "transactions.status": "open" }),
      { $set: { "transactions.$[elem].status": "overdue" } },
      expect.objectContaining({ arrayFilters: expect.any(Array) })
    )
  })
})
