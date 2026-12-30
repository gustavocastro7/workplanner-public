import { computeFactTotals } from "@/lib/service-fact/totals"

export interface FactItemPayload {
  _id?: string
  serviceId: string
  quantity: number
  unitPrice: number
  discount?: number
  providerPayment: number
  notes?: string
}

export interface FactExpensePayload {
  description: string
  amount: number
  serviceItemId?: string
  category?: string
}

export interface FactCreditPayload {
  description: string
  amount: number
}

export interface FactPayload {
  items: FactItemPayload[]
  expenses: FactExpensePayload[]
  credits: FactCreditPayload[]
}

export type ValidationResult = { ok: true } | { ok: false; error: string }

export function validateFactPayload(payload: FactPayload): ValidationResult {
  if (payload.items.length === 0) {
    return { ok: false, error: "at least one item is required" }
  }

  const isObject = (value: unknown) => typeof value === "object" && value !== null
  if (!payload.items.every(isObject) || !payload.expenses.every(isObject) || !payload.credits.every(isObject)) {
    return { ok: false, error: "items, expenses and credits must contain objects" }
  }
  if (payload.expenses.some((expense) => typeof expense.description !== "string" || !expense.description.trim())) {
    return { ok: false, error: "each expense requires a description" }
  }
  if (payload.credits.some((credit) => typeof credit.description !== "string" || !credit.description.trim())) {
    return { ok: false, error: "each credit requires a description" }
  }

  for (const item of payload.items) {
    if (!Number.isFinite(item.quantity) || item.quantity < 1) {
      return { ok: false, error: "item quantity must be at least 1" }
    }
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      return { ok: false, error: "item unitPrice must not be negative" }
    }
    if (item.discount !== undefined && (!Number.isFinite(item.discount) || item.discount < 0)) {
      return { ok: false, error: "item discount must not be negative" }
    }
    if ((item.discount ?? 0) > item.quantity * item.unitPrice) {
      return { ok: false, error: "item discount must not exceed quantity * unitPrice" }
    }
    if (!Number.isFinite(item.providerPayment) || item.providerPayment < 0) {
      return { ok: false, error: "item providerPayment must not be negative" }
    }
  }

  const itemIds = new Set(payload.items.map((item) => item._id).filter((id): id is string => Boolean(id)))
  for (const expense of payload.expenses) {
    if (!Number.isFinite(expense.amount) || expense.amount < 0) {
      return { ok: false, error: "expense amount must not be negative" }
    }
    if (expense.serviceItemId !== undefined && !itemIds.has(expense.serviceItemId)) {
      return { ok: false, error: "expense serviceItemId must reference an item of this fact" }
    }
  }

  for (const credit of payload.credits) {
    if (!Number.isFinite(credit.amount) || credit.amount < 0) {
      return { ok: false, error: "credit amount must not be negative" }
    }
  }

  if (payload.credits.length > 0 && computeFactTotals({ ...payload }).totalToCharge < 0) {
    return { ok: false, error: "credits must not exceed the subtotal" }
  }

  return { ok: true }
}

export function isValidTimeOfDay(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}
