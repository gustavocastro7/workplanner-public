"use client" // Constitution II pervasive-dashboard exception: live filters, view toggles, and a scheduling dialog span this whole page

import { useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FieldLabel } from "@/components/ui/field"
import { LocationFormDialog } from "@/components/admin/location-form-dialog"
import { collectCreateErrors, type CreateErrorKey } from "@/components/service-fact/create-form"
import { FieldError } from "@/components/service-fact/field-error"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { ChevronDown } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { addDays, addMonths, dayStart, formatCalendarDay, toCalendarDay } from "@/lib/timezone"
import { X, ExternalLink, Copy, Check, Loader2 } from "lucide-react"
import { ItemsEditor } from "@/components/service-fact/items-editor"
import { useGenerateUploadLink } from "@/hooks/use-generate-upload-link"
import { ExpensesCreditsEditor } from "@/components/service-fact/expenses-credits-editor"
import { TotalsSummary } from "@/components/service-fact/totals-summary"
import {
  detailsDraftToPayload,
  factToDetailsDraft,
  locationsForClient,
  validateDetailsDraft,
  type DetailsDraft,
} from "@/components/service-fact/details-edit"
import {
  computeDraftTotals,
  draftsToPayload,
  extraServiceOptions,
  factToDrafts,
  validateDrafts,
  type FactDrafts,
} from "@/components/service-fact/mappers"
import {
  newItemDraft,
  type FactPaymentStatus,
  type FactRef,
  type FactStatus,
  type ServiceFact,
  type ServiceOption,
} from "@/components/service-fact/types"

type ViewMode = "day" | "week" | "month" | "year"

const STATUS_LABEL: Record<FactStatus, string> = {
  scheduled: "Agendado",
  confirmed: "Confirmado",
  in_execution: "Em execução",
  executed: "Executado",
  canceled: "Cancelado",
  rescheduled: "Reagendado",
}

const STATUS_VARIANT: Record<FactStatus, "default" | "secondary" | "destructive" | "outline"> = {
  scheduled: "outline",
  confirmed: "secondary",
  in_execution: "default",
  executed: "default",
  canceled: "destructive",
  rescheduled: "secondary",
}

const STATUS_OPTIONS = Object.keys(STATUS_LABEL) as FactStatus[]

const PAYMENT_LABEL: Record<FactPaymentStatus, string> = {
  not_executed: "Não executado",
  open: "Em aberto",
  partial: "Parcial",
  paid: "Pago",
}

const PAYMENT_VARIANT: Record<FactPaymentStatus, "default" | "secondary" | "destructive" | "outline"> = {
  not_executed: "outline",
  open: "secondary",
  partial: "secondary",
  paid: "default",
}

const PAYMENT_OPTIONS = Object.keys(PAYMENT_LABEL) as FactPaymentStatus[]

interface LocationRef extends FactRef {
  clientId?: string | { _id: string } | undefined
}

interface ServiceRef extends FactRef {
  defaultPrice: number
  requiresLocation?: boolean
}

const END_OF_DAY_MS = 24 * 60 * 60 * 1000 - 1

// ServiceFact.date is stored at the calendar day's UTC midnight, so the range
// sent to the API has to be built on that same anchor. Using local midnight
// (setHours(0,0,0,0)) produced an instant offset from it — for a UTC-3 browser
// the "from" bound landed at 03:00Z and silently dropped the first day of every
// range, which in day view meant the day itself.
function startOfWeekUTC(anchor: Date) {
  const day = (anchor.getUTCDay() + 6) % 7 // Monday = 0
  return addDays(anchor, -day)
}

function getRange(viewMode: ViewMode, referenceDate: Date) {
  const [year, month] = toCalendarDay(referenceDate).split("-")
  const anchor = dayStart(toCalendarDay(referenceDate))

  let from = anchor
  let lastDay = anchor

  if (viewMode === "week") {
    from = startOfWeekUTC(anchor)
    lastDay = addDays(from, 6)
  } else if (viewMode === "month") {
    from = dayStart(`${year}-${month}-01`)
    lastDay = addDays(addMonths(from, 1), -1)
  } else if (viewMode === "year") {
    from = dayStart(`${year}-01-01`)
    lastDay = dayStart(`${year}-12-31`)
  }

  return { from, to: new Date(lastDay.getTime() + END_OF_DAY_MS) }
}

function shiftDate(viewMode: ViewMode, date: Date, direction: 1 | -1) {
  const d = new Date(date)
  if (viewMode === "day") d.setDate(d.getDate() + direction)
  else if (viewMode === "week") d.setDate(d.getDate() + 7 * direction)
  else if (viewMode === "month") d.setMonth(d.getMonth() + direction)
  else d.setFullYear(d.getFullYear() + direction)
  return d
}

interface FactForm {
  clientId: string
  locationId: string
  locationNote: string
  providerId: string
  date: string
  startTime: string
  endTime: string
  notes: string
  // D-011: "none" keeps this a one-off; the API only receives a recurrence
  // rule when the admin picks a frequency.
  recurrenceFrequency: "none" | "weekly" | "monthly"
  recurrenceInterval: string
  recurrenceUntil: string
}

function emptyForm(): FactForm {
  return {
    clientId: "",
    locationId: "",
    locationNote: "",
    providerId: "",
    date: toCalendarDay(new Date()),
    startTime: "09:00",
    endTime: "10:00",
    notes: "",
    recurrenceFrequency: "none",
    recurrenceInterval: "1",
    recurrenceUntil: "",
  }
}

function emptyDrafts(): FactDrafts {
  return { items: [newItemDraft()], expenses: [], credits: [] }
}

function itemsSummary(fact: ServiceFact): string {
  const names = fact.items.map((item) => item.serviceSnapshot?.name).filter(Boolean)
  if (names.length === 0) return "Sem serviços"
  return names.length === 1 ? names[0]! : `${names[0]} +${names.length - 1}`
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>
  } catch {
    return {}
  }
}

type CreateErrors = Partial<Record<CreateErrorKey | "items", string>>

const CREATE_ERROR_ORDER: (CreateErrorKey | "items")[] = ["clientId", "locationId", "date", "startTime", "endTime", "items"]

const CREATE_ERROR_LABEL: Record<CreateErrorKey | "items", string> = {
  clientId: "Cliente",
  locationId: "Localização",
  date: "Data",
  startTime: "Início",
  endTime: "Fim",
  items: "Serviços",
}

function focusCreateField(key: CreateErrorKey | "items") {
  const el = document.getElementById(key === "items" ? "items-section" : key)
  if (!el) return
  el.scrollIntoView({ block: "center" })
  if (el instanceof HTMLElement) el.focus()
}

export default function AgendaPage() {
  const { toast } = useToast()
  const [viewMode, setViewMode] = useState<ViewMode>("week")
  const [referenceDate, setReferenceDate] = useState(new Date())
  const [facts, setFacts] = useState<ServiceFact[]>([])
  const [loading, setLoading] = useState(true)

  const [clients, setClients] = useState<FactRef[]>([])
  const [locations, setLocations] = useState<LocationRef[]>([])
  const [providers, setProviders] = useState<FactRef[]>([])
  const [services, setServices] = useState<ServiceRef[]>([])
  const [clientPrices, setClientPrices] = useState<Record<string, number>>({})

  const [filterClient, setFilterClient] = useState<string>("all")
  const [filterLocation, setFilterLocation] = useState<string>("all")
  const [filterProvider, setFilterProvider] = useState<string>("all")
  const [filterService, setFilterService] = useState<string>("all")
  const [filterStatus, setFilterStatus] = useState<string>("all")

  const hasActiveFilters =
    filterClient !== "all" ||
    filterLocation !== "all" ||
    filterProvider !== "all" ||
    filterService !== "all" ||
    filterStatus !== "all"

  function clearAllFilters() {
    setFilterClient("all")
    setFilterLocation("all")
    setFilterProvider("all")
    setFilterService("all")
    setFilterStatus("all")
  }

  const [open, setOpen] = useState(false)
  const [newLocationOpen, setNewLocationOpen] = useState(false)
  const [form, setForm] = useState<FactForm>(emptyForm)
  const [drafts, setDrafts] = useState<FactDrafts>(emptyDrafts)
  const [showCreateErrors, setShowCreateErrors] = useState(false)
  const [createErrors, setCreateErrors] = useState<CreateErrors>({})
  const [saving, setSaving] = useState(false)
  const [selected, setSelected] = useState<ServiceFact | null>(null)
  const [editingValues, setEditingValues] = useState(false)
  const [editDrafts, setEditDrafts] = useState<FactDrafts>(emptyDrafts)
  const [showEditErrors, setShowEditErrors] = useState(false)
  const [savingValues, setSavingValues] = useState(false)
  const [editingDetails, setEditingDetails] = useState(false)
  const [detailsDraft, setDetailsDraft] = useState<DetailsDraft | null>(null)
  const [savingDetails, setSavingDetails] = useState(false)

  const range = useMemo(() => getRange(viewMode, referenceDate), [viewMode, referenceDate])

  const serviceOptions = useMemo<ServiceOption[]>(
    () => services.map((s) => ({ id: s._id, name: s.name, defaultPrice: s.defaultPrice })),
    [services]
  )

  // A fact may hold a service that is no longer active (the picker only loads
  // active ones); keep it selectable so editing does not blank the row.
  const editServiceOptions = useMemo<ServiceOption[]>(() => {
    if (!selected) return serviceOptions
    return [...serviceOptions, ...extraServiceOptions(selected, new Set(serviceOptions.map((s) => s.id)))]
  }, [serviceOptions, selected])

  async function loadReferenceData() {
    const [clientsRes, locationsRes, providersRes, servicesRes] = await Promise.all([
      fetch("/api/admin/clients?limit=100"),
      fetch("/api/admin/locations?limit=200"),
      fetch("/api/admin/providers?limit=100&isActive=true"),
      fetch("/api/admin/services?limit=100&isActive=true"),
    ])
    if (clientsRes.ok) setClients((await clientsRes.json()).clients)
    if (locationsRes.ok) setLocations((await locationsRes.json()).locations)
    if (providersRes.ok) setProviders((await providersRes.json()).providers)
    if (servicesRes.ok) setServices((await servicesRes.json()).services)
  }

  async function loadFacts() {
    setLoading(true)
    try {
      const params = new URLSearchParams({ from: range.from.toISOString(), to: range.to.toISOString() })
      if (filterClient !== "all") params.set("clientId", filterClient)
      if (filterLocation !== "all") params.set("locationId", filterLocation)
      if (filterProvider !== "all") params.set("providerId", filterProvider)
      if (filterService !== "all") params.set("serviceId", filterService)
      if (filterStatus !== "all") params.set("status", filterStatus)

      const res = await fetch(`/api/admin/service-facts?${params.toString()}`)
      if (!res.ok) throw new Error("Failed to load service facts")
      const data = await res.json()
      setFacts(data.facts)
    } catch {
      toast({ variant: "destructive", title: "Erro ao carregar agenda" })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReferenceData()
  }, [])

  useEffect(() => {
    loadFacts()
    // eslint-disable-next-line
  }, [range.from.getTime(), range.to.getTime(), filterClient, filterLocation, filterProvider, filterService, filterStatus])

  useEffect(() => {
    if (!form.clientId) {
      setClientPrices({})
      return
    }
    fetch(`/api/admin/clients/${form.clientId}/prices`)
      .then((res) => (res.ok ? res.json() : { prices: [] }))
      .then((data) => {
        const map: Record<string, number> = {}
        for (const p of data.prices) map[p.serviceId._id] = p.price
        setClientPrices(map)
      })
  }, [form.clientId])

  // Free-text location is only offered when every chosen service is
  // location-free; with no service chosen yet the location select applies.
  const detailsLocationRequired = useMemo(
    () => (selected ? selected.items.some((item) => services.find((sv) => sv._id === item.serviceId)?.requiresLocation !== false) : false),
    [selected, services]
  )

  const selectedServicesRequireLocation = useMemo(() => {
    const chosen = drafts.items.filter((item) => item.serviceId)
    if (chosen.length === 0) return true
    return chosen.some((item) => services.find((s) => s._id === item.serviceId)?.requiresLocation !== false)
  }, [drafts.items, services])

  const createTotals = useMemo(() => computeDraftTotals(drafts), [drafts])
  const editTotals = useMemo(() => computeDraftTotals(editDrafts), [editDrafts])

  function resetCreateForm() {
    setForm(emptyForm())
    setDrafts(emptyDrafts())
    setShowCreateErrors(false)
    setCreateErrors({})
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const errors: CreateErrors = collectCreateErrors({
      clientId: form.clientId,
      date: form.date,
      startTime: form.startTime,
      endTime: form.endTime,
      locationId: form.locationId,
      locationNote: form.locationNote,
      locationRequired: selectedServicesRequireLocation,
    })
    const itemsError = validateDrafts(drafts)
    if (itemsError) errors.items = itemsError
    const firstKey = CREATE_ERROR_ORDER.find((key) => errors[key])
    if (firstKey) {
      setShowCreateErrors(true)
      setCreateErrors(errors)
      toast({ variant: "destructive", title: errors[firstKey] ?? "Verifique os campos.", description: CREATE_ERROR_LABEL[firstKey] })
      requestAnimationFrame(() => focusCreateField(firstKey))
      return
    }
    setCreateErrors({})
    setSaving(true)
    try {
      const { recurrenceFrequency, recurrenceInterval, recurrenceUntil } = form
      const res = await fetch("/api/admin/service-facts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: form.clientId,
          date: form.date,
          startTime: form.startTime,
          endTime: form.endTime,
          locationId: form.locationId || undefined,
          locationNote: form.locationNote || undefined,
          providerId: form.providerId || undefined,
          notes: form.notes || undefined,
          ...draftsToPayload(drafts),
          ...(recurrenceFrequency !== "none"
            ? {
                recurrence: {
                  frequency: recurrenceFrequency,
                  interval: Number(recurrenceInterval) || 1,
                  ...(recurrenceUntil ? { until: recurrenceUntil } : {}),
                },
              }
            : {}),
        }),
      })
      const data = await readJson(res)
      if (!res.ok) throw new Error((data.error as string | undefined) || "Failed to create service fact")

      const created = data.occurrencesCreated as number | undefined
      const createdLabel = created && created > 1 ? `${created} agendamentos criados` : "Agendamento criado com sucesso"

      if (data.overlapWarning) {
        const overlapping = (data.overlappingFactIds as unknown[] | undefined)?.length ?? 0
        toast({
          variant: "destructive",
          title: created && created > 1 ? `${createdLabel} — com sobreposição` : "Agendamento criado com sobreposição",
          description:
            created && created > 1
              ? `${overlapping} de ${created} ocorrências conflitam com a agenda do provedor (FR-028).`
              : "Este provedor já tem outro agendamento no mesmo horário (FR-028).",
        })
      } else {
        toast({ title: createdLabel })
      }
      resetCreateForm()
      setOpen(false)
      loadFacts()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao criar agendamento" })
    } finally {
      setSaving(false)
    }
  }

  // The PUT response is not populated, so the populated GET is the source of
  // truth after every write and after a failed transition (the server rolls
  // back a failed execution, and the select must show the stored state).
  async function refreshFact(id: string) {
    try {
      const res = await fetch(`/api/admin/service-facts/${id}`)
      if (!res.ok) throw new Error("Failed to refresh service fact")
      const fact = (await res.json()) as ServiceFact
      setSelected((prev) => (prev && prev._id === id ? fact : prev))
      setFacts((prev) => prev.map((f) => (f._id === id ? { ...f, ...fact } : f)))
    } catch {
      toast({
        variant: "destructive",
        title: "Não foi possível recarregar o agendamento",
        description: "Os dados exibidos podem estar desatualizados.",
      })
    }
  }

  async function updateStatuses(
    fact: ServiceFact,
    patch: { status: FactStatus } | { paymentStatus: FactPaymentStatus },
    successTitle: string,
    failureTitle: string
  ) {
    try {
      const res = await fetch(`/api/admin/service-facts/${fact._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      })
      const data = await readJson(res)
      if (!res.ok) {
        const message = (data.error as string | undefined) || failureTitle
        toast({
          variant: "destructive",
          title: message,
          description:
            res.status === 409 || res.status === 500
              ? "A alteração não foi aplicada. O agendamento foi recarregado com o estado atual."
              : undefined,
        })
        await refreshFact(fact._id)
        return
      }
      toast({ title: successTitle })
      await refreshFact(fact._id)
      loadFacts()
    } catch {
      toast({ variant: "destructive", title: failureTitle })
      await refreshFact(fact._id)
    }
  }

  function handleStatusChange(fact: ServiceFact, status: FactStatus) {
    return updateStatuses(fact, { status }, `Status atualizado para ${STATUS_LABEL[status]}`, "Erro ao atualizar status")
  }

  function handlePaymentStatusChange(fact: ServiceFact, paymentStatus: FactPaymentStatus) {
    return updateStatuses(
      fact,
      { paymentStatus },
      `Pagamento atualizado para ${PAYMENT_LABEL[paymentStatus]}`,
      "Erro ao atualizar pagamento"
    )
  }

  function startEditingValues(fact: ServiceFact) {
    setEditDrafts(factToDrafts(fact))
    setShowEditErrors(false)
    setEditingValues(true)
  }

  async function saveFactValues() {
    if (!selected) return
    const validationError = validateDrafts(editDrafts)
    if (validationError) {
      setShowEditErrors(true)
      toast({ variant: "destructive", title: validationError })
      return
    }
    setSavingValues(true)
    try {
      const res = await fetch(`/api/admin/service-facts/${selected._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftsToPayload(editDrafts)),
      })
      const data = await readJson(res)
      if (!res.ok) throw new Error((data.error as string | undefined) || "Failed to update values")
      await refreshFact(selected._id)
      setEditingValues(false)
      toast({ title: "Valores atualizados com sucesso" })
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao atualizar valores" })
    } finally {
      setSavingValues(false)
    }
  }

  function startEditingDetails(fact: ServiceFact) {
    setDetailsDraft(factToDetailsDraft(fact))
    setEditingDetails(true)
  }

  async function saveFactDetails() {
    if (!selected || !detailsDraft) return
    const locationRequired = selected.items.some((item) => {
      const service = services.find((s) => s._id === item.serviceId)
      return service?.requiresLocation !== false
    })
    const validationError = validateDetailsDraft(detailsDraft, { locationRequired })
    if (validationError) {
      toast({ variant: "destructive", title: validationError })
      return
    }
    const payload = detailsDraftToPayload(detailsDraft, factToDetailsDraft(selected), {
      providerLocked: Boolean(selected.executedAt),
    })
    if (Object.keys(payload).length === 0) {
      setEditingDetails(false)
      return
    }
    setSavingDetails(true)
    try {
      const res = await fetch(`/api/admin/service-facts/${selected._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const data = await readJson(res)
      if (!res.ok) throw new Error((data.error as string | undefined) || "Failed to update details")
      await refreshFact(selected._id)
      loadFacts()
      setEditingDetails(false)
      toast({ title: "Dados atualizados com sucesso" })
      if (data.overlapWarning) {
        toast({
          variant: "destructive",
          title: "Conflito de horário",
          description: "O provedor já tem outro agendamento neste horário. A alteração foi salva.",
        })
      }
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao atualizar dados" })
    } finally {
      setSavingDetails(false)
    }
  }

  const { generatingLink, linkCopied, handleGenerateUploadLink } = useGenerateUploadLink(selected)

  const rangeLabel = `${formatCalendarDay(range.from)} - ${formatCalendarDay(range.to)}`

  const locationLabel = (fact: ServiceFact) =>
    fact.locationId?.name ? (
      <>
        {fact.locationId.name}
        {fact.locationId.city && ` — ${fact.locationId.city}/${fact.locationId.state}`}
      </>
    ) : (
      fact.locationNote || "Local a combinar"
    )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Agenda</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>Novo agendamento</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Novo agendamento</DialogTitle>
            </DialogHeader>
            <form noValidate onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <FieldLabel htmlFor="clientId" required>Cliente</FieldLabel>
                  <Select value={form.clientId} onValueChange={(v) => setForm({ ...form, clientId: v, locationId: "" })}>
                    <SelectTrigger id="clientId" aria-invalid={Boolean(createErrors.clientId)} aria-describedby={createErrors.clientId ? "err-clientId" : undefined}>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map((c) => (
                        <SelectItem key={c._id} value={c._id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError id="err-clientId" message={createErrors.clientId} />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="locationId" required={selectedServicesRequireLocation && !form.locationNote.trim()}>
                    Localização
                  </FieldLabel>
                  <div className="flex items-center gap-2">
                    <Select
                      value={form.locationId}
                      onValueChange={(v) => setForm({ ...form, locationId: v })}
                      disabled={!form.clientId}
                    >
                      <SelectTrigger
                        id="locationId"
                        className="flex-1"
                        aria-invalid={Boolean(createErrors.locationId)}
                        aria-describedby={createErrors.locationId ? "err-locationId" : undefined}
                      >
                        <SelectValue placeholder={form.clientId ? "Selecione" : "Escolha o cliente primeiro"} />
                      </SelectTrigger>
                      <SelectContent>
                        {locationsForClient(locations, form.clientId, form.locationId).map((l) => (
                          <SelectItem key={l._id} value={l._id}>
                            {l.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button type="button" variant="outline" size="sm" disabled={!form.clientId} onClick={() => setNewLocationOpen(true)}>
                      + Novo local
                    </Button>
                  </div>
                  <FieldError id="err-locationId" message={createErrors.locationId} />
                </div>
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="providerId">Provedor</FieldLabel>
                <Select value={form.providerId} onValueChange={(v) => setForm({ ...form, providerId: v })}>
                  <SelectTrigger id="providerId">
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {providers.map((p) => (
                      <SelectItem key={p._id} value={p._id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <FieldLabel htmlFor="locationNote">Observação de local</FieldLabel>
                <Textarea
                  id="locationNote"
                  placeholder="Ex.: combinar local com a cliente no dia"
                  value={form.locationNote}
                  onChange={(e) => setForm({ ...form, locationNote: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="space-y-1">
                  <FieldLabel htmlFor="date" required>Data</FieldLabel>
                  <Input
                    id="date" aria-invalid={Boolean(createErrors.date)} aria-describedby={createErrors.date ? "err-date" : undefined}
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    required
                  />
                  <FieldError id="err-date" message={createErrors.date} />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="startTime" required>Início</FieldLabel>
                  <Input
                    id="startTime" aria-invalid={Boolean(createErrors.startTime)} aria-describedby={createErrors.startTime ? "err-startTime" : undefined}
                    type="time"
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    required
                  />
                  <FieldError id="err-startTime" message={createErrors.startTime} />
                </div>
                <div className="space-y-1">
                  <FieldLabel htmlFor="endTime" required>Fim</FieldLabel>
                  <Input
                    id="endTime" aria-invalid={Boolean(createErrors.endTime)} aria-describedby={createErrors.endTime ? "err-endTime" : undefined}
                    type="time"
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    required
                  />
                  <FieldError id="err-endTime" message={createErrors.endTime} />
                </div>
              </div>

              <div className="space-y-2" id="items-section">
                <h3 className="text-sm font-medium">Serviços</h3>
                <ItemsEditor
                  value={drafts.items}
                  services={serviceOptions}
                  clientPrices={clientPrices}
                  showErrors={showCreateErrors}
                  onChange={(items) => setDrafts((d) => ({ ...d, items }))}
                />
                <FieldError id="err-items" message={createErrors.items} />
              </div>

              {/* Progressive disclosure: Advanced options (expenses, credits, recurrence) hidden by default */}
              <Collapsible className="rounded-lg border border-border/60 bg-muted/20 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Opções avançadas</h4>
                    <p className="text-xs text-muted-foreground/80">Despesas, créditos, repetição e notas adicionais</p>
                  </div>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" size="sm" type="button" className="gap-1 text-xs">
                      <span>Expandir</span>
                      <ChevronDown className="h-4 w-4 transition-transform duration-200" />
                    </Button>
                  </CollapsibleTrigger>
                </div>
                <CollapsibleContent className="mt-3 space-y-3 pt-3 border-t border-border/40">
                  <ExpensesCreditsEditor
                    expenses={drafts.expenses}
                    credits={drafts.credits}
                    items={drafts.items}
                    services={serviceOptions}
                    showErrors={showCreateErrors}
                    onExpensesChange={(expenses) => setDrafts((d) => ({ ...d, expenses }))}
                    onCreditsChange={(credits) => setDrafts((d) => ({ ...d, credits }))}
                  />
                  <TotalsSummary totals={createTotals} />

                  <div className="space-y-1">
                    <FieldLabel htmlFor="recurrenceFrequency">Repetição</FieldLabel>
                    <Select
                      value={form.recurrenceFrequency}
                      onValueChange={(v) => setForm({ ...form, recurrenceFrequency: v as FactForm["recurrenceFrequency"] })}
                    >
                      <SelectTrigger id="recurrenceFrequency">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Não repetir</SelectItem>
                        <SelectItem value="weekly">Semanalmente</SelectItem>
                        <SelectItem value="monthly">Mensalmente</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {form.recurrenceFrequency !== "none" && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <FieldLabel htmlFor="recurrenceInterval">
                          A cada ({form.recurrenceFrequency === "weekly" ? "semanas" : "meses"})
                        </FieldLabel>
                        <Input
                          id="recurrenceInterval"
                          type="number"
                          min={1}
                          value={form.recurrenceInterval}
                          onChange={(e) => setForm({ ...form, recurrenceInterval: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <FieldLabel htmlFor="recurrenceUntil">Repetir até</FieldLabel>
                        <Input
                          id="recurrenceUntil"
                          type="date"
                          min={form.date}
                          value={form.recurrenceUntil}
                          onChange={(e) => setForm({ ...form, recurrenceUntil: e.target.value })}
                        />
                        <p className="text-xs text-muted-foreground">Em branco: até 12 meses.</p>
                      </div>
                    </div>
                  )}
                  <div className="space-y-1">
                    <FieldLabel htmlFor="notes">Notas</FieldLabel>
                    <Textarea id="notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                  </div>
                </CollapsibleContent>
              </Collapsible>
              <DialogFooter className="sticky bottom-0 -mx-6 -mb-6 mt-2 border-t bg-background px-6 py-3">
                <Button type="submit" disabled={saving}>
                  {saving ? "Salvando..." : "Salvar"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
        <LocationFormDialog
          open={newLocationOpen}
          onOpenChange={setNewLocationOpen}
          clientId={form.clientId}
          onSaved={async ({ _id }) => {
            await loadReferenceData()
            setForm((f) => ({ ...f, locationId: _id }))
          }}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(["day", "week", "month", "year"] as ViewMode[]).map((mode) => (
          <Button key={mode} size="sm" variant={viewMode === mode ? "default" : "outline"} onClick={() => setViewMode(mode)}>
            {{ day: "Dia", week: "Semana", month: "Mês", year: "Ano" }[mode]}
          </Button>
        ))}
        <Button size="sm" variant="ghost" onClick={() => setReferenceDate((d) => shiftDate(viewMode, d, -1))}>
          ←
        </Button>
        <span className="text-sm text-muted-foreground">{rangeLabel}</span>
        <Button size="sm" variant="ghost" onClick={() => setReferenceDate((d) => shiftDate(viewMode, d, 1))}>
          →
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setReferenceDate(new Date())}>
          Hoje
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Select value={filterClient} onValueChange={setFilterClient}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Cliente" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os clientes</SelectItem>
            {clients.map((c) => (
              <SelectItem key={c._id} value={c._id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterLocation} onValueChange={setFilterLocation}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Localização" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as localizações</SelectItem>
            {locations.map((l) => (
              <SelectItem key={l._id} value={l._id}>
                {l.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterProvider} onValueChange={setFilterProvider}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Provedor" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os provedores</SelectItem>
            {providers.map((p) => (
              <SelectItem key={p._id} value={p._id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterService} onValueChange={setFilterService}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Serviço" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os serviços</SelectItem>
            {services.map((s) => (
              <SelectItem key={s._id} value={s._id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            {STATUS_OPTIONS.map((s) => (
              <SelectItem key={s} value={s}>
                {STATUS_LABEL[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {hasActiveFilters && (
        <Button variant="ghost" size="sm" onClick={clearAllFilters}>
          <X className="h-4 w-4 mr-1" />
          Limpar filtros
        </Button>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{facts.length} agendamento(s)</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : facts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum agendamento neste período.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {facts.map((a) => (
                <button
                  key={a._id}
                  type="button"
                  onClick={() => {
                    setEditingValues(false)
                    setSelected(a)
                    // The list route omits photos, signature and executionNotes.
                    refreshFact(a._id)
                  }}
                  className="rounded-lg border p-3 text-left transition-colors hover:border-primary/50 hover:bg-accent/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{formatCalendarDay(a.date)}</span>
                    <div className="flex flex-wrap justify-end gap-1">
                      <Badge variant={STATUS_VARIANT[a.status]}>{STATUS_LABEL[a.status]}</Badge>
                      <Badge variant={PAYMENT_VARIANT[a.paymentStatus]}>{PAYMENT_LABEL[a.paymentStatus]}</Badge>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {a.startTime} - {a.endTime}
                  </p>
                  <p className="mt-2 cell-clip text-sm font-medium">{a.clientId?.name ?? a.clientSnapshot?.name}</p>
                  <p className="cell-clip text-xs text-muted-foreground">{itemsSummary(a)}</p>
                  <p className="cell-clip text-xs text-muted-foreground">
                    {a.providerId?.name || a.providerSnapshot?.name || "Sem provedor"}
                  </p>
                  <p className="mt-2 text-sm">Lucro: R$ {a.profit.toFixed(2)}</p>
                  <div className="mt-2 flex items-center gap-1 text-xs text-primary">
                    <ExternalLink className="h-3 w-3" />
                    <span>Acessar</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={!!selected}
        onOpenChange={(o) => {
          if (!o) {
            setSelected(null)
            setEditingValues(false)
            setEditingDetails(false)
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Detalhes do agendamento</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3">
              {!editingDetails ? (
                <>
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-muted-foreground">Cliente</p>
                      <p className="font-medium">{selected.clientId?.name ?? selected.clientSnapshot?.name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Localização</p>
                      <p className="font-medium">{locationLabel(selected)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Provedor</p>
                      <p className="font-medium">{selected.providerId?.name || selected.providerSnapshot?.name || "Sem provedor"}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Data</p>
                      <p className="font-medium">{formatCalendarDay(selected.date)}</p>
                    </div>
                    <div className="sm:col-span-2">
                      <p className="text-xs text-muted-foreground">Horário</p>
                      <p className="font-medium">
                        {selected.startTime} - {selected.endTime}
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => startEditingDetails(selected)}>
                    Editar dados
                  </Button>
                </>
              ) : (
                detailsDraft && (
                  <div className="space-y-3 rounded-md border p-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <div className="space-y-1">
                        <FieldLabel htmlFor="edit-date" required>Data</FieldLabel>
                        <Input
                          id="edit-date"
                          type="date"
                          value={detailsDraft.date}
                          onChange={(e) => setDetailsDraft({ ...detailsDraft, date: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <FieldLabel htmlFor="edit-start" required>Início</FieldLabel>
                        <Input
                          id="edit-start"
                          type="time"
                          value={detailsDraft.startTime}
                          onChange={(e) => setDetailsDraft({ ...detailsDraft, startTime: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <FieldLabel htmlFor="edit-end" required>Fim</FieldLabel>
                        <Input
                          id="edit-end"
                          type="time"
                          value={detailsDraft.endTime}
                          onChange={(e) => setDetailsDraft({ ...detailsDraft, endTime: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="space-y-1">
                        <FieldLabel htmlFor="edit-provider">Provedor</FieldLabel>
                        <Select
                          value={detailsDraft.providerId || "none"}
                          onValueChange={(v) => setDetailsDraft({ ...detailsDraft, providerId: v === "none" ? "" : v })}
                          disabled={Boolean(selected.executedAt)}
                        >
                          <SelectTrigger id="edit-provider">
                            <SelectValue placeholder="Sem provedor" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Sem provedor</SelectItem>
                            {providers.map((p) => (
                              <SelectItem key={p._id} value={p._id}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {selected.executedAt && (
                          <p className="text-xs text-muted-foreground">
                            O provedor não pode ser alterado após a execução, pois os lançamentos financeiros já foram
                            gerados.
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <FieldLabel htmlFor="edit-location" required={detailsLocationRequired && !detailsDraft.locationNote.trim()}>Localização</FieldLabel>
                        <Select
                          value={detailsDraft.locationId || "none"}
                          onValueChange={(v) => setDetailsDraft({ ...detailsDraft, locationId: v === "none" ? "" : v })}
                        >
                          <SelectTrigger id="edit-location">
                            <SelectValue placeholder="Sem localização" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Sem localização</SelectItem>
                            {locationsForClient(locations, selected.clientId?._id, detailsDraft.locationId).map((l) => (
                              <SelectItem key={l._id} value={l._id}>
                                {l.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <FieldLabel htmlFor="edit-location-note">Observação do local</FieldLabel>
                      <Input
                        id="edit-location-note"
                        value={detailsDraft.locationNote}
                        onChange={(e) => setDetailsDraft({ ...detailsDraft, locationNote: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <FieldLabel htmlFor="edit-notes">Notas</FieldLabel>
                      <Textarea
                        id="edit-notes"
                        value={detailsDraft.notes}
                        onChange={(e) => setDetailsDraft({ ...detailsDraft, notes: e.target.value })}
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={saveFactDetails} disabled={savingDetails}>
                        {savingDetails ? "Salvando..." : "Salvar dados"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingDetails(false)}
                        disabled={savingDetails}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                )
              )}

              {!editingValues ? (
                <div className="space-y-3">
                  <div className="space-y-2">
                    <h4 className="text-sm font-medium">Serviços</h4>
                    <ul className="space-y-1 text-sm">
                      {selected.items.map((item) => (
                        <li key={item._id} className="rounded-md border p-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium">{item.serviceSnapshot?.name}</span>
                            <span>R$ {item.total.toFixed(2)}</span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {item.quantity} × R$ {item.unitPrice.toFixed(2)}
                            {item.discount ? ` − desconto R$ ${item.discount.toFixed(2)}` : ""} · Provedor: R${" "}
                            {item.providerPayment.toFixed(2)}
                          </p>
                          {item.notes && <p className="text-xs text-muted-foreground">{item.notes}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                  {selected.expenses.length > 0 && (
                    <div className="space-y-1">
                      <h4 className="text-sm font-medium">Despesas</h4>
                      <ul className="space-y-1 text-sm">
                        {selected.expenses.map((expense) => {
                          const linked = selected.items.find((item) => item._id === expense.serviceItemId)
                          return (
                            <li key={expense._id} className="flex items-center justify-between gap-2">
                              <span>
                                {expense.description}
                                {expense.category ? ` (${expense.category})` : ""}
                                {linked ? ` — ${linked.serviceSnapshot?.name}` : ""}
                              </span>
                              <span>R$ {expense.amount.toFixed(2)}</span>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )}
                  {selected.credits.length > 0 && (
                    <div className="space-y-1">
                      <h4 className="text-sm font-medium">Créditos</h4>
                      <ul className="space-y-1 text-sm">
                        {selected.credits.map((credit) => (
                          <li key={credit._id} className="flex items-center justify-between gap-2">
                            <span>{credit.description}</span>
                            <span>R$ {credit.amount.toFixed(2)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <TotalsSummary totals={selected} />
                  <Button variant="outline" size="sm" onClick={() => startEditingValues(selected)}>
                    Editar valores
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  <ItemsEditor
                    value={editDrafts.items}
                    services={editServiceOptions}
                    showErrors={showEditErrors}
                    disabled={savingValues || Boolean(selected.executedAt)}
                    onChange={(items) => setEditDrafts((d) => ({ ...d, items }))}
                  />
                  {selected.executedAt && (
                    <p className="text-xs text-muted-foreground">
                      Serviços e créditos não podem ser alterados após a execução, pois os lançamentos financeiros já
                      foram gerados. Despesas continuam editáveis.
                    </p>
                  )}
                  <ExpensesCreditsEditor
                    expenses={editDrafts.expenses}
                    credits={editDrafts.credits}
                    items={editDrafts.items}
                    services={editServiceOptions}
                    showErrors={showEditErrors}
                    disabled={savingValues}
                    creditsDisabled={Boolean(selected.executedAt)}
                    onExpensesChange={(expenses) => setEditDrafts((d) => ({ ...d, expenses }))}
                    onCreditsChange={(credits) => setEditDrafts((d) => ({ ...d, credits }))}
                  />
                  <TotalsSummary totals={editTotals} />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={saveFactValues} disabled={savingValues}>
                      {savingValues ? "Salvando..." : "Salvar valores"}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setEditingValues(false)} disabled={savingValues}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              )}
              {!editingDetails && selected.notes && (
                <div>
                  <p className="text-xs text-muted-foreground">Notas</p>
                  <p className="text-sm">{selected.notes}</p>
                </div>
              )}
              {selected.executionNotes && (
                <div>
                  <p className="text-xs text-muted-foreground">Notas da execução</p>
                  <p className="text-sm">{selected.executionNotes}</p>
                </div>
              )}

              {/* Field Operations */}
              {(selected.checkedInAt || (selected.photos && selected.photos.length > 0) || selected.signature || selected.providerId) && (
                <div className="space-y-3 border-t pt-3">
                  <h4 className="text-sm font-medium">Operações em campo</h4>

                  {selected.checkedInAt && (
                    <div>
                      <p className="text-xs text-muted-foreground">Check-in</p>
                      <p className="text-sm">
                        {new Date(selected.checkedInAt).toLocaleString("pt-BR")}
                        {selected.checkedInLocation && (
                          <span className="ml-2 text-muted-foreground">±{selected.checkedInLocation.accuracy}m</span>
                        )}
                      </p>
                    </div>
                  )}

                  {selected.photos && selected.photos.length > 0 && (
                    <div>
                      <p className="text-xs text-muted-foreground">Fotos ({selected.photos.length})</p>
                      <div className="flex gap-2 overflow-x-auto">
                        {selected.photos.map((photo, i) => (
                          <img
                            key={i}
                            src={photo.thumbUrl}
                            alt={photo.caption || `Foto ${i + 1}`}
                            className="h-20 w-20 rounded-lg object-cover"
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {selected.signature && (
                    <div>
                      <p className="text-xs text-muted-foreground">
                        Assinatura{selected.signature.clientName ? ` — ${selected.signature.clientName}` : ""}
                      </p>
                      <img src={selected.signature.data} alt="Assinatura" className="max-h-24 rounded border" />
                    </div>
                  )}

                  {selected.providerId && (
                    <div>
                      <p className="text-xs text-muted-foreground">Upload de fotos em massa</p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleGenerateUploadLink}
                        disabled={generatingLink}
                      >
                        {generatingLink ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                            Gerando...
                          </>
                        ) : linkCopied ? (
                          <>
                            <Check className="h-4 w-4 mr-2 text-green-600" />
                            Copiado!
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4 mr-2" />
                            Copiar Link de Upload
                          </>
                        )}
                      </Button>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Link expira em 7 dias. Compartilhe com o provedor via WhatsApp.
                      </p>
                    </div>
                  )}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="fact-status">Status de execução</Label>
                  <Select
                    value={selected.status}
                    disabled={Boolean(selected.executedAt)}
                    onValueChange={(v) => handleStatusChange(selected, v as FactStatus)}
                  >
                    <SelectTrigger id="fact-status">
                      <Badge variant={STATUS_VARIANT[selected.status]}>{STATUS_LABEL[selected.status]}</Badge>
                    </SelectTrigger>
                    <SelectContent>
                      {STATUS_OPTIONS.map((s) => (
                        <SelectItem key={s} value={s}>
                          {STATUS_LABEL[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="fact-payment-status">Status de pagamento</Label>
                  <Select
                    value={selected.paymentStatus}
                    disabled={!selected.executedAt}
                    onValueChange={(v) => handlePaymentStatusChange(selected, v as FactPaymentStatus)}
                  >
                    <SelectTrigger id="fact-payment-status">
                      <Badge variant={PAYMENT_VARIANT[selected.paymentStatus]}>{PAYMENT_LABEL[selected.paymentStatus]}</Badge>
                    </SelectTrigger>
                    <SelectContent>
                      {PAYMENT_OPTIONS.filter((s) => s !== "not_executed").map((s) => (
                        <SelectItem key={s} value={s}>
                          {PAYMENT_LABEL[s]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {selected.executedAt
                      ? "Pagamento parcial ou pago é definido manualmente."
                      : "Disponível após a execução do serviço."}
                  </p>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
