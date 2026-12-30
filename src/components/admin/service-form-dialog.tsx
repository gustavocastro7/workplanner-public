"use client"

import { useEffect, useState } from "react"

import { Input } from "@/components/ui/input"
import { Field } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { FormDialog } from "@/components/ui/form-dialog"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"

export interface ServiceRecord {
  _id: string
  name: string
  category: string
  description?: string
  estimatedDuration: number
  defaultPrice: number
  isActive: boolean
  requiresLocation?: boolean
}

interface ServiceFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  service?: ServiceRecord | undefined
  categories: { _id: string; name: string }[]
  onSaved: () => void
}

interface ServiceForm {
  name: string
  category: string
  description: string
  estimatedDuration: number | ""
  defaultPrice: number | ""
  requiresLocation: boolean
  isActive: boolean
}

const EMPTY_FORM: ServiceForm = {
  name: "",
  category: "",
  description: "",
  estimatedDuration: 60,
  defaultPrice: 0,
  requiresLocation: true,
  isActive: true,
}

function toForm(service?: ServiceRecord): ServiceForm {
  if (!service) return EMPTY_FORM
  return {
    name: service.name,
    category: service.category,
    description: service.description ?? "",
    estimatedDuration: service.estimatedDuration,
    defaultPrice: service.defaultPrice,
    requiresLocation: service.requiresLocation !== false,
    isActive: service.isActive,
  }
}

export function ServiceFormDialog({ open, onOpenChange, service, categories, onSaved }: ServiceFormDialogProps) {
  const { toast } = useToast()
  const [form, setForm] = useState<ServiceForm>(() => toForm(service))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) setForm(toForm(service))
  }, [open, service])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (form.estimatedDuration === "" || form.estimatedDuration <= 0) {
      toast({ variant: "destructive", title: "Informe a duração estimada" })
      return
    }
    if (form.defaultPrice === "" || form.defaultPrice < 0) {
      toast({ variant: "destructive", title: "Informe o valor padrão" })
      return
    }
    setSaving(true)
    try {
      const { name, category, description, estimatedDuration, defaultPrice, requiresLocation } = form
      const createBody = { name, category, description, estimatedDuration, defaultPrice, requiresLocation }
      const res = await fetch(service ? `/api/admin/services/${service._id}` : "/api/admin/services", {
        method: service ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(service ? form : createBody),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to save service")
      toast({ title: service ? "Serviço atualizado com sucesso" : "Serviço criado com sucesso" })
      onOpenChange(false)
      onSaved()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao salvar serviço" })
    } finally {
      setSaving(false)
    }
  }

  const categoryNames = categories.map((c) => c.name)
  const options = form.category && !categoryNames.includes(form.category) ? [form.category, ...categoryNames] : categoryNames

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={service ? "Editar serviço" : "Novo serviço"} onSubmit={handleSubmit} saving={saving}>
      <Field label="Nome" htmlFor="svc-name" required>
        <Input id="svc-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      </Field>
      <Field label="Categoria" htmlFor="svc-category" required>
        <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
          <SelectTrigger id="svc-category">
            <SelectValue placeholder="Selecione uma categoria" />
          </SelectTrigger>
          <SelectContent>
            {options.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {options.length === 0 && (
          <p className="text-xs text-muted-foreground">Nenhuma categoria cadastrada. Cadastre uma na aba Categorias.</p>
        )}
      </Field>
      <Field label="Duração estimada (min)" htmlFor="svc-duration" required>
        <Input
          id="svc-duration"
          type="number"
          min={1}
          value={form.estimatedDuration}
          onChange={(e) => setForm({ ...form, estimatedDuration: e.target.value === "" ? "" : Number(e.target.value) })}
          required
        />
      </Field>
      <Field label="Valor padrão (R$)" htmlFor="svc-price" required>
        <Input
          id="svc-price"
          type="number"
          min={0}
          step="0.01"
          value={form.defaultPrice}
          onChange={(e) => setForm({ ...form, defaultPrice: e.target.value === "" ? "" : Number(e.target.value) })}
          required
        />
      </Field>
      <div className="flex items-center gap-2">
        <Checkbox
          id="svc-requires-location"
          checked={form.requiresLocation}
          onCheckedChange={(checked) => setForm({ ...form, requiresLocation: checked === true })}
        />
        <Label htmlFor="svc-requires-location" className="cursor-pointer text-sm font-normal">
          Exige local cadastrado
        </Label>
      </div>
      {service && (
        <div className="flex items-center gap-2">
          <Checkbox
            id="svc-active"
            checked={form.isActive}
            onCheckedChange={(checked) => setForm({ ...form, isActive: checked === true })}
          />
          <Label htmlFor="svc-active" className="cursor-pointer text-sm font-normal">
            Serviço ativo
          </Label>
        </div>
      )}
      <Field label="Descrição" htmlFor="svc-description">
        <Textarea
          id="svc-description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </Field>
    </FormDialog>
  )
}
