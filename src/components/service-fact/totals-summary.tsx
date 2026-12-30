import type { FactTotals } from "@/lib/service-fact/totals"
import { cn } from "@/lib/utils"

interface TotalsSummaryProps {
  totals: FactTotals
  className?: string
}

function money(value: number): string {
  return `R$ ${value.toFixed(2)}`
}

function Line({ testId, label, value, strong }: { testId: string; label: string; value: number; strong?: boolean }) {
  return (
    <div data-testid={testId} className={cn("flex items-center justify-between gap-2", strong && "font-semibold")}>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{money(value)}</dd>
    </div>
  )
}

export function TotalsSummary({ totals, className }: TotalsSummaryProps) {
  return (
    <dl className={cn("space-y-1 rounded-md border p-3 text-sm", className)} aria-label="Totais">
      <Line testId="subtotal" label="Subtotal" value={totals.subtotal} />
      <Line testId="discounts" label="Descontos (já aplicados)" value={totals.discountTotal} />
      <Line testId="credits" label="Créditos" value={totals.creditsTotal} />
      <Line testId="expenses" label="Despesas" value={totals.expensesTotal} />
      <Line testId="total-to-charge" label="Total a cobrar" value={totals.totalToCharge} strong />
      <Line testId="provider-payment" label="Pagamento ao provedor" value={totals.totalProviderPayment} />
      <Line testId="profit" label="Lucro" value={totals.profit} strong />
    </dl>
  )
}
