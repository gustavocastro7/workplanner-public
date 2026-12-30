"use client"

import { useId } from "react"
import { Plus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { cn } from "@/lib/utils"
import { newItemDraft, type FactItemDraft, type ServiceOption } from "./types"

interface ItemsEditorProps {
  value: FactItemDraft[]
  services: ServiceOption[]
  clientPrices?: Record<string, number>
  onChange: (items: FactItemDraft[]) => void
  showErrors?: boolean
  disabled?: boolean
}

const NATIVE_SELECT_CLASS =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"

function toNumber(raw: string): number {
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : 0
}

export function getItemErrors(item: FactItemDraft, requireService: boolean): string[] {
  const errors: string[] = []
  if (requireService && !item.serviceId) errors.push("Selecione um serviço.")
  if (!Number.isFinite(item.quantity) || item.quantity < 1) errors.push("A quantidade mínima é 1.")
  if (item.unitPrice < 0) errors.push("O preço unitário não pode ser negativo.")
  if (item.discount < 0) errors.push("O desconto não pode ser negativo.")
  else if (item.discount > item.quantity * item.unitPrice) errors.push("O desconto não pode exceder quantidade × preço.")
  if (item.providerPayment < 0) errors.push("O valor ao provedor não pode ser negativo.")
  return errors
}

export function ItemsEditor({ value, services, clientPrices, onChange, showErrors = false, disabled = false }: ItemsEditorProps) {
  const baseId = useId()

  function update(index: number, patch: Partial<FactItemDraft>) {
    onChange(value.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  }

  function chooseService(index: number, serviceId: string) {
    const service = services.find((s) => s.id === serviceId)
    const unitPrice = clientPrices?.[serviceId] ?? service?.defaultPrice
    update(index, unitPrice === undefined ? { serviceId } : { serviceId, unitPrice })
  }

  return (
    <div className="space-y-3">
      {value.length === 0 && (
        <p className="text-sm text-muted-foreground">Adicione ao menos um serviço.</p>
      )}
      {value.map((item, index) => {
        const id = `${baseId}-${item.key}`
        const errors = getItemErrors(item, showErrors)
        return (
          <fieldset key={item.key} className="space-y-2 rounded-md border p-3" disabled={disabled}>
            <legend className="px-1 text-xs text-muted-foreground">Item {index + 1}</legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor={`${id}-service`}>Serviço</Label>
                <select
                  id={`${id}-service`}
                  className={NATIVE_SELECT_CLASS}
                  value={item.serviceId}
                  onChange={(e) => chooseService(index, e.target.value)}
                >
                  <option value="">Selecione</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-quantity`}>Quantidade</Label>
                <Input
                  id={`${id}-quantity`}
                  type="number"
                  min={1}
                  step={1}
                  value={item.quantity}
                  onChange={(e) => update(index, { quantity: toNumber(e.target.value) })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-unitPrice`}>Preço unitário (R$)</Label>
                <Input
                  id={`${id}-unitPrice`}
                  type="number"
                  min={0}
                  step="0.01"
                  value={item.unitPrice}
                  onChange={(e) => update(index, { unitPrice: toNumber(e.target.value) })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-discount`}>Desconto (R$)</Label>
                <Input
                  id={`${id}-discount`}
                  type="number"
                  min={0}
                  step="0.01"
                  value={item.discount}
                  onChange={(e) => update(index, { discount: toNumber(e.target.value) })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-providerPayment`}>Valor ao provedor (total da linha)</Label>
                <Input
                  id={`${id}-providerPayment`}
                  type="number"
                  min={0}
                  step="0.01"
                  value={item.providerPayment}
                  onChange={(e) => update(index, { providerPayment: toNumber(e.target.value) })}
                />
              </div>
            </div>
            <div className="flex items-start justify-between gap-2">
              <p role={errors.length > 0 ? "alert" : undefined} className={cn("text-xs", errors.length > 0 && "text-destructive")}>
                {errors.join(" ")}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remover item ${index + 1}`}
                disabled={disabled || value.length <= 1}
                onClick={() => onChange(value.filter((_, i) => i !== index))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </fieldset>
        )
      })}
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onChange([...value, newItemDraft()])}>
        <Plus className="mr-1 h-4 w-4" />
        Adicionar serviço
      </Button>
    </div>
  )
}
