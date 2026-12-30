import { describe, it, expect } from "vitest"
import mongoose from "mongoose"
import { buildProviderOverlapFilter } from "@/lib/service-fact/overlaps"

const tenantId = new mongoose.Types.ObjectId()
const providerId = new mongoose.Types.ObjectId()
const date = new Date("2026-11-02")

describe("buildProviderOverlapFilter", () => {
  it("scopes to tenant, provider and date", () => {
    const filter = buildProviderOverlapFilter({ tenantId, providerId, date, startTime: "09:00", endTime: "10:00" })
    expect(filter).toMatchObject({ tenantId, providerId, date })
  })

  // [RF-3]
  it("returns null when there is no provider, so unassigned facts never conflict", () => {
    expect(buildProviderOverlapFilter({ tenantId, providerId: undefined, date, startTime: "09:00", endTime: "10:00" })).toBeNull()
  })

  it("ignores canceled facts", () => {
    const filter = buildProviderOverlapFilter({ tenantId, providerId, date, startTime: "09:00", endTime: "10:00" })
    expect(filter).toMatchObject({ status: { $ne: "canceled" } })
  })

  it("matches time ranges that overlap the requested slot", () => {
    const filter = buildProviderOverlapFilter({ tenantId, providerId, date, startTime: "09:00", endTime: "10:00" })
    expect(filter).toMatchObject({ startTime: { $lt: "10:00" }, endTime: { $gt: "09:00" } })
  })

  it("excludes the fact being edited", () => {
    const self = new mongoose.Types.ObjectId()
    const filter = buildProviderOverlapFilter({
      tenantId,
      providerId,
      date,
      startTime: "09:00",
      endTime: "10:00",
      excludeId: self,
    })
    expect(filter).toMatchObject({ _id: { $ne: self } })
  })
})
