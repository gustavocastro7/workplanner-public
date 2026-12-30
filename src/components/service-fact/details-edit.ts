import type { ServiceFact } from "./types"

export interface DetailsDraft {
  date: string
  startTime: string
  endTime: string
  providerId: string
  locationId: string
  locationNote: string
  notes: string
}

export function factToDetailsDraft(fact: ServiceFact): DetailsDraft {
  return {
    date: new Date(fact.date).toISOString().slice(0, 10),
    startTime: fact.startTime,
    endTime: fact.endTime,
    providerId: fact.providerId?._id ?? "",
    locationId: fact.locationId?._id ?? "",
    locationNote: fact.locationNote ?? "",
    notes: fact.notes ?? "",
  }
}

export function validateDetailsDraft(draft: DetailsDraft, options: { locationRequired?: boolean } = {}): string | null {
  if (!draft.date) return "Informe a data"
  if (!draft.startTime || !draft.endTime) return "Informe o horário de início e fim"
  if (draft.endTime <= draft.startTime) return "O horário final deve ser depois do inicial"
  if (options.locationRequired && !draft.locationId && !draft.locationNote.trim()) {
    return "Este agendamento exige uma localização ou uma observação de local"
  }
  return null
}

interface LocationOption {
  _id: string
  clientId?: string | { _id: string } | undefined
}

export function locationsForClient<T extends LocationOption>(
  locations: T[],
  clientId: string | undefined,
  currentLocationId: string
): T[] {
  if (!clientId) return locations
  return locations.filter((location) => {
    if (location._id === currentLocationId) return true
    const owner = typeof location.clientId === "object" ? location.clientId?._id : location.clientId
    return owner === clientId
  })
}

const OPTIONAL_FIELDS = ["locationId", "locationNote", "notes"] as const

export function detailsDraftToPayload(
  draft: DetailsDraft,
  original: DetailsDraft,
  options: { providerLocked: boolean }
): Record<string, string | null> {
  const payload: Record<string, string | null> = {}

  for (const field of ["date", "startTime", "endTime"] as const) {
    if (draft[field] !== original[field]) payload[field] = draft[field]
  }
  if (!options.providerLocked && draft.providerId !== original.providerId) {
    payload.providerId = draft.providerId === "" ? null : draft.providerId
  }
  for (const field of OPTIONAL_FIELDS) {
    if (draft[field] !== original[field]) payload[field] = draft[field] === "" ? null : draft[field]
  }

  return payload
}
