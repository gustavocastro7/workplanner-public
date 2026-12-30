import { computeFactTotals, type FactTotals } from "@/lib/service-fact/totals"
import { validateFactPayload, type FactCreditPayload, type FactExpensePayload, type FactItemPayload } from "@/lib/service-fact/validation"
import { DRAFT_KEY_PREFIX, type FactCreditDraft, type FactExpenseDraft, type FactItemDraft, type ServiceFact, type ServiceOption } from "./types"

export interface FactDrafts {
  items: FactItemDraft[]
  expenses: FactExpenseDraft[]
  credits: FactCreditDraft[]
}

export interface FactBodyParts {
  items: FactItemPayload[]
  expenses: Array<FactExpensePayload & { _id?: string }>
  credits: Array<FactCreditPayload & { _id?: string }>
}

// Rows created in the dialog carry a client-only key; only stored rows have a
// real id, which the server uses to keep createdAt/createdBy on update.
function storedId(key: string): { _id: string } | Record<string, never> {
  return key.startsWith(DRAFT_KEY_PREFIX) ? {} : { _id: key }
}

export function extraServiceOptions(fact: ServiceFact, known: Set<string>): ServiceOption[] {
  const extra: ServiceOption[] = []
  for (const item of fact.items) {
    if (item.serviceId && !known.has(item.serviceId)) {
      known.add(item.serviceId)
      extra.push({
        id: item.serviceId,
        name: `${item.serviceSnapshot?.name ?? "Serviço"} (serviço removido ou inativo)`,
        defaultPrice: item.unitPrice,
      })
    }
  }
  return extra
}

export function factToDrafts(fact: ServiceFact): FactDrafts {
  return {
    items: fact.items.map((item) => ({
      key: item._id,
      serviceId: item.serviceId ?? "",
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount: item.discount ?? 0,
      providerPayment: item.providerPayment,
      ...(item.notes ? { notes: item.notes } : {}),
    })),
    expenses: fact.expenses.map((expense) => ({
      key: expense._id,
      description: expense.description,
      amount: expense.amount,
      category: expense.category ?? "",
      serviceItemId: expense.serviceItemId ?? "",
    })),
    credits: fact.credits.map((credit) => ({
      key: credit._id,
      description: credit.description,
      amount: credit.amount,
    })),
  }
}

// An expense may only reference an item that is still part of the fact, so a
// link to a removed row is dropped instead of failing server validation.
export function draftsToPayload(drafts: FactDrafts): FactBodyParts {
  const itemKeys = new Set(drafts.items.map((item) => item.key))
  return {
    items: drafts.items.map((item) => ({
      _id: item.key,
      serviceId: item.serviceId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount: item.discount,
      providerPayment: item.providerPayment,
      ...(item.notes ? { notes: item.notes } : {}),
    })),
    expenses: drafts.expenses.map((expense) => ({
      ...storedId(expense.key),
      description: expense.description.trim(),
      amount: expense.amount,
      ...(expense.serviceItemId && itemKeys.has(expense.serviceItemId) ? { serviceItemId: expense.serviceItemId } : {}),
      ...(expense.category.trim() ? { category: expense.category.trim() } : {}),
    })),
    credits: drafts.credits.map((credit) => ({ ...storedId(credit.key), description: credit.description.trim(), amount: credit.amount })),
  }
}

export function computeDraftTotals(drafts: FactDrafts): FactTotals {
  return computeFactTotals(draftsToPayload(drafts))
}

export function validateDrafts(drafts: FactDrafts): string | null {
  if (drafts.items.some((item) => !item.serviceId)) return "Selecione o serviço de cada item."
  if (drafts.expenses.some((expense) => !expense.description.trim())) return "Informe a descrição de cada despesa."
  if (drafts.credits.some((credit) => !credit.description.trim())) return "Informe a descrição de cada crédito."
  const result = validateFactPayload(draftsToPayload(drafts))
  return result.ok ? null : result.error
}
