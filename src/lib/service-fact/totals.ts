export interface TotalsItemInput {
  quantity: number
  unitPrice: number
  discount?: number
  providerPayment: number
}

export interface TotalsAmountInput {
  amount: number
}

export interface FactTotals {
  subtotal: number
  discountTotal: number
  expensesTotal: number
  creditsTotal: number
  totalToCharge: number
  totalProviderPayment: number
  profit: number
}

const toCents = (value: number) => Math.round(value * 100) / 100

const sum = (values: number[]) => values.reduce((acc, value) => acc + value, 0)

export function computeItemTotal(item: Pick<TotalsItemInput, "quantity" | "unitPrice" | "discount">): number {
  return toCents(item.quantity * item.unitPrice - (item.discount ?? 0))
}

export function computeFactTotals(input: {
  items: TotalsItemInput[]
  expenses: TotalsAmountInput[]
  credits: TotalsAmountInput[]
}): FactTotals {
  const subtotal = toCents(sum(input.items.map(computeItemTotal)))
  const discountTotal = toCents(sum(input.items.map((item) => item.discount ?? 0)))
  const expensesTotal = toCents(sum(input.expenses.map((expense) => expense.amount)))
  const creditsTotal = toCents(sum(input.credits.map((credit) => credit.amount)))
  const totalToCharge = toCents(subtotal - creditsTotal)
  const totalProviderPayment = toCents(sum(input.items.map((item) => item.providerPayment)))
  const profit = toCents(totalToCharge - expensesTotal - totalProviderPayment)

  return {
    subtotal,
    discountTotal,
    expensesTotal,
    creditsTotal,
    totalToCharge,
    totalProviderPayment,
    profit,
  }
}
