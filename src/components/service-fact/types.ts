export interface ServiceOption {
  id: string
  name: string
  defaultPrice: number
}

export interface FactItemDraft {
  key: string
  serviceId: string
  quantity: number
  unitPrice: number
  discount: number
  providerPayment: number
  notes?: string
}

export interface FactExpenseDraft {
  key: string
  description: string
  amount: number
  category: string
  serviceItemId: string
}

export interface FactCreditDraft {
  key: string
  description: string
  amount: number
}

export const DRAFT_KEY_PREFIX = "draft-"

let draftCounter = 0

export function newDraftKey(): string {
  draftCounter += 1
  return `${DRAFT_KEY_PREFIX}${Date.now().toString(36)}-${draftCounter}`
}

export function newItemDraft(): FactItemDraft {
  return { key: newDraftKey(), serviceId: "", quantity: 1, unitPrice: 0, discount: 0, providerPayment: 0 }
}

export function newExpenseDraft(): FactExpenseDraft {
  return { key: newDraftKey(), description: "", amount: 0, category: "", serviceItemId: "" }
}

export function newCreditDraft(): FactCreditDraft {
  return { key: newDraftKey(), description: "", amount: 0 }
}

export type FactStatus = "scheduled" | "confirmed" | "in_execution" | "executed" | "canceled" | "rescheduled"

export type FactPaymentStatus = "not_executed" | "open" | "partial" | "paid"

export interface FactRef {
  _id: string
  name: string
}

export interface FactItemView {
  _id: string
  serviceId?: string
  serviceSnapshot: { name: string; category?: string }
  quantity: number
  unitPrice: number
  discount?: number
  providerPayment: number
  total: number
  notes?: string
}

export interface FactExpenseView {
  _id: string
  description: string
  amount: number
  serviceItemId?: string
  category?: string
}

export interface FactCreditView {
  _id: string
  description: string
  amount: number
}

export interface ServiceFact {
  _id: string
  clientId?: FactRef
  clientSnapshot?: { name: string }
  locationId?: FactRef & { city?: string; state?: string }
  locationSnapshot?: { name: string; city?: string; state?: string }
  locationNote?: string
  providerId?: FactRef
  providerSnapshot?: { name: string }
  date: string
  startTime: string
  endTime: string
  status: FactStatus
  paymentStatus: FactPaymentStatus
  items: FactItemView[]
  expenses: FactExpenseView[]
  credits: FactCreditView[]
  subtotal: number
  discountTotal: number
  expensesTotal: number
  creditsTotal: number
  totalToCharge: number
  totalProviderPayment: number
  profit: number
  notes?: string
  executionNotes?: string
  executedAt?: string | Date
  checkedInAt?: string | Date
  checkedInLocation?: { lat: number; lng: number; accuracy: number }
  photos?: Array<{ url: string; thumbUrl: string; caption?: string; uploadedAt: string | Date }>
  signature?: { data: string; signedAt: string; signedBy?: string; clientName?: string }
}
