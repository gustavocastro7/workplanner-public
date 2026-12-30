import { describe, it, expect, vi, beforeEach } from "vitest"
import mongoose from "mongoose"

const tenantId = new mongoose.Types.ObjectId()
const factId = new mongoose.Types.ObjectId()
const clientId = new mongoose.Types.ObjectId()
const providerId = new mongoose.Types.ObjectId()

const findOneAndUpdate = vi.fn()
vi.mock("@/models/ServiceFact", () => ({
  default: { findOneAndUpdate: (...args: unknown[]) => findOneAndUpdate(...args) },
}))
const ledger = vi.fn()
vi.mock("@/lib/ledger", () => ({ recordAppointmentExecution: (...args: unknown[]) => ledger(...args) }))

const { executeServiceFact } = await import("@/lib/service-fact/execution")

const fact = { _id: factId, clientId, status: "scheduled" as const, paymentStatus: "not_executed" as const }
const totals = { totalToCharge: 100, totalProviderPayment: 40 }

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => undefined)
  ledger.mockResolvedValue({})
  findOneAndUpdate.mockImplementation(async (_filter: unknown, update: { $set?: Record<string, unknown> }) => ({ ...update.$set }))
})

describe("executeServiceFact", () => {
  it("persists behind a compare-and-set, marks payment open and records the ledger", async () => {
    const result = await executeServiceFact({ tenantId, fact, providerId, totals, set: { notes: "x" } })

    expect(result.outcome).toBe("executed")
    const [filter, update] = findOneAndUpdate.mock.calls[0]!
    expect(filter).toEqual({ _id: factId, tenantId, executedAt: null })
    expect(update.$set).toMatchObject({ status: "executed", paymentStatus: "open", notes: "x" })
    expect(update.$set.executedAt).toBeInstanceOf(Date)
    expect(ledger).toHaveBeenCalledTimes(1)
    expect(ledger).toHaveBeenCalledWith(tenantId, {
      _id: factId,
      clientId,
      providerId,
      clientCharge: 100,
      providerPayment: 40,
      referenceType: "service_fact",
    })
    expect(result.outcome === "executed" && result.ledgerRecorded).toBe(true)
  })

  it("forwards unset fields to the same atomic update", async () => {
    await executeServiceFact({ tenantId, fact, totals, unset: { providerId: "" } })
    expect(findOneAndUpdate.mock.calls[0]![1].$unset).toEqual({ providerId: "" })
  })

  it("returns conflict without touching the ledger when the compare-and-set loses", async () => {
    findOneAndUpdate.mockResolvedValue(null)
    const result = await executeServiceFact({ tenantId, fact, providerId, totals })
    expect(result).toEqual({ outcome: "conflict" })
    expect(ledger).not.toHaveBeenCalled()
    expect(findOneAndUpdate).toHaveBeenCalledTimes(1)
  })

  it("reverts the execution and reports failure when the ledger throws", async () => {
    ledger.mockRejectedValue(new Error("ledger down"))
    const result = await executeServiceFact({ tenantId, fact, providerId, totals })

    expect(result).toEqual({ outcome: "ledger_failed" })
    const executedAt = findOneAndUpdate.mock.calls[0]![1].$set.executedAt
    const [filter, update] = findOneAndUpdate.mock.calls[1]!
    expect(filter).toEqual({ _id: factId, tenantId, executedAt })
    expect(update).toEqual({
      $set: { status: "scheduled", paymentStatus: "not_executed" },
      $unset: { executedAt: "" },
    })
  })

  it("restores the caller's previous values when the ledger throws", async () => {
    ledger.mockRejectedValue(new Error("ledger down"))
    await executeServiceFact({
      tenantId,
      fact,
      providerId,
      totals,
      set: { notes: "new" },
      revert: { set: { notes: "old" }, unset: { locationNote: "" } },
    })

    expect(findOneAndUpdate.mock.calls[1]![1]).toEqual({
      $set: { notes: "old", status: "scheduled", paymentStatus: "not_executed" },
      $unset: { locationNote: "", executedAt: "" },
    })
  })

  it("marks executed without a ledger call when both totals are zero", async () => {
    const result = await executeServiceFact({
      tenantId,
      fact,
      providerId,
      totals: { totalToCharge: 0, totalProviderPayment: 0 },
    })
    expect(result.outcome).toBe("executed")
    expect(result.outcome === "executed" && result.ledgerRecorded).toBe(false)
    expect(ledger).not.toHaveBeenCalled()
  })

  it("passes no provider to the ledger when none is given", async () => {
    await executeServiceFact({ tenantId, fact, totals })
    expect(ledger.mock.calls[0]![1].providerId).toBeUndefined()
  })
})
