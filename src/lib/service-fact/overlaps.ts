import type mongoose from "mongoose"

interface OverlapInput {
  tenantId: mongoose.Types.ObjectId
  providerId: mongoose.Types.ObjectId | string | undefined
  date: Date
  startTime: string
  endTime: string
  excludeId?: mongoose.Types.ObjectId | string
}

// FR-028: same provider, same date, overlapping time range, not canceled.
export function buildProviderOverlapFilter(input: OverlapInput) {
  if (!input.providerId) return null
  return {
    tenantId: input.tenantId,
    providerId: input.providerId,
    date: input.date,
    status: { $ne: "canceled" },
    startTime: { $lt: input.endTime },
    endTime: { $gt: input.startTime },
    ...(input.excludeId ? { _id: { $ne: input.excludeId } } : {}),
  }
}
