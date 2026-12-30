interface PhotoSource {
  _id?: unknown
  url: string
  thumbUrl: string
  caption?: string
  uploadedAt: unknown
}

interface ProviderFactSource {
  _id: unknown
  date: unknown
  startTime: string
  endTime: string
  status: string
  paymentStatus?: string
  items?: Array<{ serviceSnapshot?: { name: string; category?: string }; quantity?: number }>
  clientSnapshot?: { name: string }
  locationId?: { coordinates?: { lat: number; lng: number } } | null
  locationSnapshot?: { name: string; address?: string; city?: string; state?: string }
  locationNote?: string
  notes?: string
  executionNotes?: string
  executedAt?: unknown
  checkedInAt?: unknown
  checkedInLocation?: { lat: number; lng: number; accuracy: number }
  photos?: PhotoSource[]
  signature?: { data: string; signedAt: unknown; signedBy?: string; clientName?: string }
  totalProviderPayment?: number
}

function defined<T extends Record<string, unknown>>(value: T) {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined))
}

// Allowlist: the client charge, margin, expenses, credits, per-line prices,
// tenantId and clientId must never reach the provider.
export function toProviderFact(fact: ProviderFactSource) {
  return defined({
    _id: fact._id,
    date: fact.date,
    startTime: fact.startTime,
    endTime: fact.endTime,
    status: fact.status,
    paymentStatus: fact.paymentStatus,
    items: (fact.items ?? []).map((item) =>
      defined({
        serviceSnapshot: item.serviceSnapshot
          ? defined({ name: item.serviceSnapshot.name, category: item.serviceSnapshot.category })
          : undefined,
        quantity: item.quantity,
      })
    ),
    clientSnapshot: fact.clientSnapshot ? { name: fact.clientSnapshot.name } : undefined,
    locationId: fact.locationId?.coordinates ? { coordinates: fact.locationId.coordinates } : undefined,
    locationSnapshot: fact.locationSnapshot
      ? defined({
          name: fact.locationSnapshot.name,
          address: fact.locationSnapshot.address,
          city: fact.locationSnapshot.city,
          state: fact.locationSnapshot.state,
        })
      : undefined,
    locationNote: fact.locationNote,
    notes: fact.notes,
    executionNotes: fact.executionNotes,
    executedAt: fact.executedAt,
    checkedInAt: fact.checkedInAt,
    checkedInLocation: fact.checkedInLocation,
    photos: fact.photos?.map((photo) =>
      defined({
        _id: photo._id,
        url: photo.url,
        thumbUrl: photo.thumbUrl,
        caption: photo.caption,
        uploadedAt: photo.uploadedAt,
      })
    ),
    signature: fact.signature
      ? defined({
          data: fact.signature.data,
          signedAt: fact.signature.signedAt,
          signedBy: fact.signature.signedBy,
          clientName: fact.signature.clientName,
        })
      : undefined,
    totalProviderPayment: fact.totalProviderPayment,
  })
}
