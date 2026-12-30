import { validateDetailsDraft } from "@/components/service-fact/details-edit"

export interface CreateFormInput {
  clientId: string
  date: string
  startTime: string
  endTime: string
  locationId: string
  locationNote: string
  locationRequired: boolean
}

export type CreateErrorKey = "clientId" | "locationId" | "date" | "startTime" | "endTime"

export function collectCreateErrors(input: CreateFormInput): Partial<Record<CreateErrorKey, string>> {
  const errors: Partial<Record<CreateErrorKey, string>> = {}
  if (!input.clientId) errors.clientId = "Selecione o cliente."
  if (input.locationRequired && !input.locationId && !input.locationNote.trim()) {
    errors.locationId = "Selecione o local ou informe uma observação de local."
  }
  if (!input.date) errors.date = "Informe a data."
  if (!input.startTime) errors.startTime = "Informe o horário de início."
  if (!input.endTime) errors.endTime = "Informe o horário de fim."
  else if (input.startTime && input.endTime <= input.startTime) {
    errors.endTime = "O horário final deve ser depois do inicial."
  }
  return errors
}

export function validateCreateForm(input: CreateFormInput): string | null {
  const first = Object.values(collectCreateErrors(input))[0]
  if (first) return first
  return validateDetailsDraft(
    { date: input.date, startTime: input.startTime, endTime: input.endTime, providerId: "", locationId: input.locationId, locationNote: input.locationNote, notes: "" },
    { locationRequired: false }
  )
}
