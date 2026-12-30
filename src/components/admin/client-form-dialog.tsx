"use client"

import { useEffect, useState } from "react"

import { Input } from "@/components/ui/input"
import { Field } from "@/components/ui/field"
import { FormDialog } from "@/components/ui/form-dialog"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"

export interface ClientRecord {
  _id: string
  name: string
  businessName?: string
  document?: string
  email?: string
  phone?: string
  notes?: string
  status: "active" | "inactive"
}

interface ClientFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  client?: ClientRecord | undefined
  onSaved: () => void
}

interface ClientForm {
  name: string
  businessName: string
  document: string
  email: string
  phone: string
  notes: string
  status: "active" | "inactive"
}

const EMPTY_FORM: ClientForm = { name: "", businessName: "", document: "", email: "", phone: "", notes: "", status: "active" }

function toForm(client?: ClientRecord): ClientForm {
  if (!client) return EMPTY_FORM
  return {
    name: client.name,
    businessName: client.businessName ?? "",
    document: client.document ?? "",
    email: client.email ?? "",
    phone: client.phone ?? "",
    notes: client.notes ?? "",
    status: client.status,
  }
}

export function ClientFormDialog({ open, onOpenChange, client, onSaved }: ClientFormDialogProps) {
  const { toast } = useToast()
  const [form, setForm] = useState<ClientForm>(() => toForm(client))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) setForm(toForm(client))
  }, [open, client])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch(client ? `/api/admin/clients/${client._id}` : "/api/admin/clients", {
        method: client ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to save client")
      toast({ title: client ? "Cliente atualizado com sucesso" : "Cliente criado com sucesso" })
      onOpenChange(false)
      onSaved()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao salvar cliente" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={client ? "Editar cliente" : "Novo cliente"} onSubmit={handleSubmit} saving={saving}>
      <Field label="Nome" htmlFor="client-name" required>
        <Input id="client-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      </Field>
      <Field label="Razão social" htmlFor="client-business">
        <Input
          id="client-business"
          value={form.businessName}
          onChange={(e) => setForm({ ...form, businessName: e.target.value })}
        />
      </Field>
      <Field label="Documento" htmlFor="client-document">
        <Input
          id="client-document"
          value={form.document}
          onChange={(e) => setForm({ ...form, document: e.target.value })}
        />
      </Field>
      <Field label="Email" htmlFor="client-email">
        <Input
          id="client-email"
          type="email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />
      </Field>
      <Field label="Telefone" htmlFor="client-phone">
        <Input id="client-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      </Field>
      {client && (
        <Field label="Status" htmlFor="client-status">
          <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as ClientForm["status"] })}>
            <SelectTrigger id="client-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Ativo</SelectItem>
              <SelectItem value="inactive">Inativo</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      )}
      <Field label="Notas" htmlFor="client-notes">
        <Textarea id="client-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </Field>
    </FormDialog>
  )
}
