interface IdLike {
  toString(): string
}

interface Reference {
  _id?: IdLike
  name?: string
}

type RefOrId = Reference | IdLike | null | undefined

export interface LegacyFactInput {
  _id: IdLike
  clientId?: RefOrId
  clientSnapshot?: { name?: string }
  locationId?: RefOrId
  locationSnapshot?: { name?: string }
  locationNote?: string
  providerId?: RefOrId
  providerSnapshot?: { name?: string }
  items?: Array<{ serviceId?: IdLike; serviceSnapshot?: { name?: string } }>
  date: Date | string
  startTime: string
  endTime: string
  totalToCharge: number
  totalProviderPayment: number
  status: string
  notes?: string
  createdAt: Date
  updatedAt: Date
}

export interface LegacyAppointment {
  _id: string
  clientId: string | undefined
  clientName: string | undefined
  locationId: string | undefined
  locationName: string | undefined
  locationNote: string | undefined
  serviceId: string | undefined
  serviceName: string | undefined
  providerId: string | null
  providerName: string | null
  date: string
  startTime: string
  endTime: string
  clientCharge: number
  providerPayment: number
  profit: number
  status: string
  notes: string | undefined
  createdAt: string
  updatedAt: string
}

function isReference(value: RefOrId): value is Reference {
  return typeof value === "object" && value !== null && ("name" in value || "_id" in value)
}

function refId(value: RefOrId): string | undefined {
  if (value === null || value === undefined) return undefined
  if (isReference(value)) return value._id?.toString()
  return value.toString()
}

function refName(value: RefOrId, fallback?: string): string | undefined {
  return (isReference(value) ? value.name : undefined) ?? fallback
}

export function toLegacyAppointment(fact: LegacyFactInput): LegacyAppointment {
  const firstItem = fact.items?.[0]
  const providerId = refId(fact.providerId)

  return {
    _id: fact._id.toString(),
    clientId: refId(fact.clientId),
    clientName: refName(fact.clientId, fact.clientSnapshot?.name),
    locationId: refId(fact.locationId),
    locationName: refName(fact.locationId, fact.locationSnapshot?.name),
    locationNote: fact.locationNote,
    serviceId: firstItem?.serviceId?.toString(),
    serviceName: firstItem?.serviceSnapshot?.name,
    providerId: providerId ?? null,
    providerName: providerId ? (refName(fact.providerId, fact.providerSnapshot?.name) ?? null) : null,
    date: fact.date instanceof Date ? fact.date.toISOString().split("T")[0]! : fact.date,
    startTime: fact.startTime,
    endTime: fact.endTime,
    clientCharge: fact.totalToCharge,
    providerPayment: fact.totalProviderPayment,
    profit: Math.max(0, fact.totalToCharge - fact.totalProviderPayment),
    status: fact.status,
    notes: fact.notes,
    createdAt: fact.createdAt.toISOString(),
    updatedAt: fact.updatedAt.toISOString(),
  }
}
