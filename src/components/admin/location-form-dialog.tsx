"use client"

import { useEffect, useState } from "react"

import { Input } from "@/components/ui/input"
import { Field } from "@/components/ui/field"
import { FormDialog } from "@/components/ui/form-dialog"
import { useToast } from "@/components/ui/use-toast"

export interface LocationRecord {
  _id: string
  name: string
  address?: string
  city?: string
  state?: string
  zip?: string
  contactName?: string
  contactPhone?: string
}

interface LocationFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  clientId: string
  location?: LocationRecord | undefined
  onSaved: (location: { _id: string }) => void
}

interface LocationForm {
  name: string
  address: string
  city: string
  state: string
  zip: string
  contactName: string
  contactPhone: string
}

const EMPTY_FORM: LocationForm = { name: "", address: "", city: "", state: "", zip: "", contactName: "", contactPhone: "" }

function toForm(location?: LocationRecord): LocationForm {
  if (!location) return EMPTY_FORM
  return {
    name: location.name,
    address: location.address ?? "",
    city: location.city ?? "",
    state: location.state ?? "",
    zip: location.zip ?? "",
    contactName: location.contactName ?? "",
    contactPhone: location.contactPhone ?? "",
  }
}

export function LocationFormDialog({ open, onOpenChange, clientId, location, onSaved }: LocationFormDialogProps) {
  const { toast } = useToast()
  const [form, setForm] = useState<LocationForm>(() => toForm(location))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) setForm(toForm(location))
  }, [open, location])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch(location ? `/api/admin/locations/${location._id}` : "/api/admin/locations", {
        method: location ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(location ? form : { ...form, clientId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to save location")
      toast({ title: location ? "Localização atualizada com sucesso" : "Localização criada com sucesso" })
      onOpenChange(false)
      onSaved({ _id: data._id as string })
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao salvar localização" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={location ? "Editar localização" : "Nova localização"} onSubmit={handleSubmit} saving={saving}>
      <Field label="Nome" htmlFor="loc-name" required>
        <Input id="loc-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      </Field>
      <Field label="Endereço" htmlFor="loc-address">
        <Input id="loc-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
      </Field>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Field label="Cidade" htmlFor="loc-city">
          <Input id="loc-city" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
        </Field>
        <Field label="Estado" htmlFor="loc-state">
          <Input id="loc-state" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
        </Field>
        <Field label="CEP" htmlFor="loc-zip">
          <Input id="loc-zip" value={form.zip} onChange={(e) => setForm({ ...form, zip: e.target.value })} />
        </Field>
      </div>
      <Field label="Contato local" htmlFor="loc-contact">
        <Input
          id="loc-contact"
          value={form.contactName}
          onChange={(e) => setForm({ ...form, contactName: e.target.value })}
        />
      </Field>
      <Field label="Telefone do contato" htmlFor="loc-phone">
        <Input
          id="loc-phone"
          value={form.contactPhone}
          onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
        />
      </Field>
    </FormDialog>
  )
}
