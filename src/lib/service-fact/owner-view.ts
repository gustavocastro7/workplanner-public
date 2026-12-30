interface OwnerFactSource {
  _id: unknown
  date: unknown
  startTime: string
  endTime: string
  status: string
  items?: Array<{ serviceSnapshot?: { name: string; category?: string }; quantity?: number }>
  locationSnapshot?: { name: string; address?: string; city?: string; state?: string }
  locationNote?: string
  totalToCharge?: number
}

function defined<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined))
}

// Allowlist: owners already received the client charge from the old route, so
// only totalToCharge is kept. Provider payment, margin, expenses, credits,
// per-line prices, tenantId and the provider/client identities stay out.
export function toOwnerFact(fact: OwnerFactSource) {
  return defined({
    _id: fact._id,
    date: fact.date,
    startTime: fact.startTime,
    endTime: fact.endTime,
    status: fact.status,
    items: (fact.items ?? []).map((item) =>
      defined({
        serviceSnapshot: item.serviceSnapshot
          ? defined({ name: item.serviceSnapshot.name, category: item.serviceSnapshot.category })
          : undefined,
        quantity: item.quantity,
      })
    ),
    locationSnapshot: fact.locationSnapshot
      ? defined({
          name: fact.locationSnapshot.name,
          address: fact.locationSnapshot.address,
          city: fact.locationSnapshot.city,
          state: fact.locationSnapshot.state,
        })
      : undefined,
    locationNote: fact.locationNote,
    totalToCharge: fact.totalToCharge,
  })
}
