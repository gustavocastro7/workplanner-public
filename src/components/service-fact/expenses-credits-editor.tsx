"use client"

import { useId } from "react"
import { Plus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  newCreditDraft,
  newExpenseDraft,
  type FactCreditDraft,
  type FactExpenseDraft,
  type FactItemDraft,
  type ServiceOption,
} from "./types"

interface ExpensesCreditsEditorProps {
  expenses: FactExpenseDraft[]
  credits: FactCreditDraft[]
  items: FactItemDraft[]
  services: ServiceOption[]
  onExpensesChange: (expenses: FactExpenseDraft[]) => void
  onCreditsChange: (credits: FactCreditDraft[]) => void
  creditsDisabled?: boolean
  showErrors?: boolean
  disabled?: boolean
}

const NATIVE_SELECT_CLASS =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"

function toNumber(raw: string): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : 0
}

function RowFooter({ errors, removeLabel, onRemove }: { errors: string[]; removeLabel: string; onRemove: () => void }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <p role={errors.length > 0 ? "alert" : undefined} className="text-xs text-destructive">
        {errors.join(" ")}
      </p>
      <Button type="button" variant="ghost" size="sm" aria-label={removeLabel} onClick={onRemove}>
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  )
}

export function ExpensesCreditsEditor({
  expenses,
  credits,
  items,
  services,
  onExpensesChange,
  onCreditsChange,
  showErrors = false,
  disabled = false,
  creditsDisabled = false,
}: ExpensesCreditsEditorProps) {
  const baseId = useId()
  const creditsLocked = disabled || creditsDisabled

  function updateExpense(index: number, patch: Partial<FactExpenseDraft>) {
    onExpensesChange(expenses.map((e, i) => (i === index ? { ...e, ...patch } : e)))
  }

  function updateCredit(index: number, patch: Partial<FactCreditDraft>) {
    onCreditsChange(credits.map((c, i) => (i === index ? { ...c, ...patch } : c)))
  }

  function itemLabel(item: FactItemDraft, index: number): string {
    const name = services.find((s) => s.id === item.serviceId)?.name
    return name ? `Item ${index + 1} — ${name}` : `Item ${index + 1}`
  }

  return (
    <div className="space-y-4">
      <section className="space-y-2" aria-label="Despesas">
        <h4 className="text-sm font-medium">Despesas</h4>
        {expenses.map((expense, index) => {
          const id = `${baseId}-e-${expense.key}`
          const errors: string[] = []
          if (showErrors && !expense.description.trim()) errors.push("Informe a descrição da despesa.")
          if (expense.amount < 0) errors.push("O valor da despesa não pode ser negativo.")
          return (
            <fieldset key={expense.key} className="space-y-2 rounded-md border p-3" disabled={disabled}>
              <legend className="px-1 text-xs text-muted-foreground">Despesa {index + 1}</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor={`${id}-description`}>Descrição da despesa</Label>
                  <Input
                    id={`${id}-description`}
                    value={expense.description}
                    onChange={(e) => updateExpense(index, { description: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${id}-amount`}>Valor da despesa (R$)</Label>
                  <Input
                    id={`${id}-amount`}
                    type="number"
                    min={0}
                    step="0.01"
                    value={expense.amount}
                    onChange={(e) => updateExpense(index, { amount: toNumber(e.target.value) })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${id}-category`}>Categoria da despesa (opcional)</Label>
                  <Input
                    id={`${id}-category`}
                    value={expense.category}
                    onChange={(e) => updateExpense(index, { category: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${id}-item`}>Item da despesa (opcional)</Label>
                  <select
                    id={`${id}-item`}
                    className={NATIVE_SELECT_CLASS}
                    value={expense.serviceItemId}
                    onChange={(e) => updateExpense(index, { serviceItemId: e.target.value })}
                  >
                    <option value="">Fato inteiro (sem item)</option>
                    {items.map((item, itemIndex) => (
                      <option key={item.key} value={item.key}>
                        {itemLabel(item, itemIndex)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <RowFooter
                errors={errors}
                removeLabel={`Remover despesa ${index + 1}`}
                onRemove={() => onExpensesChange(expenses.filter((_, i) => i !== index))}
              />
            </fieldset>
          )
        })}
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onExpensesChange([...expenses, newExpenseDraft()])}>
          <Plus className="mr-1 h-4 w-4" />
          Adicionar despesa
        </Button>
      </section>

      <section className="space-y-2" aria-label="Créditos">
        <h4 className="text-sm font-medium">Créditos</h4>
        {credits.map((credit, index) => {
          const id = `${baseId}-c-${credit.key}`
          const errors: string[] = []
          if (showErrors && !credit.description.trim()) errors.push("Informe a descrição do crédito.")
          if (credit.amount < 0) errors.push("O valor do crédito não pode ser negativo.")
          return (
            <fieldset key={credit.key} className="space-y-2 rounded-md border p-3" disabled={creditsLocked}>
              <legend className="px-1 text-xs text-muted-foreground">Crédito {index + 1}</legend>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor={`${id}-description`}>Descrição do crédito</Label>
                  <Input
                    id={`${id}-description`}
                    value={credit.description}
                    onChange={(e) => updateCredit(index, { description: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`${id}-amount`}>Valor do crédito (R$)</Label>
                  <Input
                    id={`${id}-amount`}
                    type="number"
                    min={0}
                    step="0.01"
                    value={credit.amount}
                    onChange={(e) => updateCredit(index, { amount: toNumber(e.target.value) })}
                  />
                </div>
              </div>
              <RowFooter
                errors={errors}
                removeLabel={`Remover crédito ${index + 1}`}
                onRemove={() => onCreditsChange(credits.filter((_, i) => i !== index))}
              />
            </fieldset>
          )
        })}
        <Button type="button" variant="outline" size="sm" disabled={creditsLocked} onClick={() => onCreditsChange([...credits, newCreditDraft()])}>
          <Plus className="mr-1 h-4 w-4" />
          Adicionar crédito
        </Button>
      </section>
    </div>
  )
}
