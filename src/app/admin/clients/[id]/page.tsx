"use client" // Constitution II pervasive-dashboard exception: locations CRUD and per-service pricing forms span this whole page

import { useEffect, useState, use } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useToast } from "@/components/ui/use-toast"
import { ClientFormDialog, type ClientRecord } from "@/components/admin/client-form-dialog"
import { LocationFormDialog } from "@/components/admin/location-form-dialog"
import { Pencil } from "lucide-react"

interface Location {
  _id: string
  name: string
  address?: string
  city?: string
  state?: string
  zip?: string
  contactName?: string
  contactPhone?: string
  ownerUserId?: string
}

interface Service {
  _id: string
  name: string
  category: string
}

interface ClientServicePrice {
  _id: string
  serviceId: Service
  price: number
}

export default function ClientDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { toast } = useToast()

  const [client, setClient] = useState<ClientRecord | null>(null)
  const [clientOpen, setClientOpen] = useState(false)
  const [locations, setLocations] = useState<Location[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [prices, setPrices] = useState<ClientServicePrice[]>([])
  const [locationDialogOpen, setLocationDialogOpen] = useState(false)
  const [editingLocation, setEditingLocation] = useState<Location | undefined>(undefined)
  const [priceServiceId, setPriceServiceId] = useState("")
  const [priceValue, setPriceValue] = useState("")
  const [saving, setSaving] = useState(false)
  const [ownerLinkTarget, setOwnerLinkTarget] = useState<Location | null>(null)
  const [ownerLinkForm, setOwnerLinkForm] = useState({ name: "", email: "", password: "" })
  const [linkingOwner, setLinkingOwner] = useState(false)

  async function loadClient() {
    const res = await fetch(`/api/admin/clients/${id}`)
    if (res.ok) setClient(await res.json())
  }

  async function loadLocations() {
    const res = await fetch(`/api/admin/locations?clientId=${id}&limit=50`)
    if (res.ok) {
      const data = await res.json()
      setLocations(data.locations)
    }
  }

  async function loadServices() {
    const res = await fetch(`/api/admin/services?limit=100&isActive=true`)
    if (res.ok) {
      const data = await res.json()
      setServices(data.services)
    }
  }

  async function loadPrices() {
    const res = await fetch(`/api/admin/clients/${id}/prices`)
    if (res.ok) {
      const data = await res.json()
      setPrices(data.prices)
    }
  }

  useEffect(() => {
    loadClient()
    loadLocations()
    loadServices()
    loadPrices()
  }, [id])

  async function handleLinkOwner(e: React.FormEvent) {
    e.preventDefault()
    if (!ownerLinkTarget) return
    setLinkingOwner(true)
    try {
      const res = await fetch(`/api/admin/locations/${ownerLinkTarget._id}/link-owner`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ownerLinkForm),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to link owner")
      toast({ title: data.created ? "Usuário criado e vinculado" : "Usuário existente vinculado" })
      setOwnerLinkTarget(null)
      setOwnerLinkForm({ name: "", email: "", password: "" })
      loadLocations()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao vincular proprietário" })
    } finally {
      setLinkingOwner(false)
    }
  }

  async function handleSetPrice(e: React.FormEvent) {
    e.preventDefault()
    if (!priceServiceId || priceValue === "") return
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/clients/${id}/prices`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId: priceServiceId, price: Number(priceValue) }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to set price")
      toast({ title: "Preço definido com sucesso" })
      setPriceServiceId("")
      setPriceValue("")
      loadPrices()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao definir preço" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">{client?.name ?? "Detalhes do cliente"}</h1>
        {client && (
          <Button variant="outline" size="sm" onClick={() => setClientOpen(true)}>
            Editar cliente
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Localizações</CardTitle>
          <Button
            size="sm"
            onClick={() => {
              setEditingLocation(undefined)
              setLocationDialogOpen(true)
            }}
          >
            Nova localização
          </Button>
        </CardHeader>
        <CardContent>
          {locations.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma localização cadastrada.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead>
                  <TableHead>Endereço</TableHead>
                  <TableHead>Cidade/Estado</TableHead>
                  <TableHead>Proprietário</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {locations.map((loc) => (
                  <TableRow key={loc._id}>
                    <TableCell className="font-medium">{loc.name}</TableCell>
                    <TableCell>{loc.address}</TableCell>
                    <TableCell>
                      {loc.city}/{loc.state}
                    </TableCell>
                    <TableCell>
                      <Badge variant={loc.ownerUserId ? "default" : "outline"}>
                        {loc.ownerUserId ? "Login vinculado" : "Sem login"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Editar ${loc.name}`}
                        onClick={() => {
                          setEditingLocation(loc)
                          setLocationDialogOpen(true)
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {!loc.ownerUserId && (
                        <Button variant="ghost" size="sm" onClick={() => setOwnerLinkTarget(loc)}>
                          Vincular proprietário
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <LocationFormDialog
        open={locationDialogOpen}
        onOpenChange={setLocationDialogOpen}
        clientId={id}
        location={editingLocation}
        onSaved={loadLocations}
      />

      {client && <ClientFormDialog open={clientOpen} onOpenChange={setClientOpen} client={client} onSaved={loadClient} />}

      <Dialog open={!!ownerLinkTarget} onOpenChange={(open) => !open && setOwnerLinkTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vincular proprietário — {ownerLinkTarget?.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleLinkOwner} className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Informe o email. Se já existir uma conta, ela será vinculada como proprietário desta localização; caso
              contrário, informe nome e senha para criar uma conta nova.
            </p>
            <div className="space-y-1">
              <Label htmlFor="owner-name">Nome (só para conta nova)</Label>
              <Input
                id="owner-name"
                value={ownerLinkForm.name}
                onChange={(e) => setOwnerLinkForm({ ...ownerLinkForm, name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="owner-email">Email</Label>
              <Input
                id="owner-email"
                type="email"
                value={ownerLinkForm.email}
                onChange={(e) => setOwnerLinkForm({ ...ownerLinkForm, email: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="owner-password">Senha (só para conta nova)</Label>
              <Input
                id="owner-password"
                type="password"
                value={ownerLinkForm.password}
                onChange={(e) => setOwnerLinkForm({ ...ownerLinkForm, password: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={linkingOwner}>
                {linkingOwner ? "Vinculando..." : "Vincular"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader>
          <CardTitle>Preços por serviço</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSetPrice} className="flex items-end gap-2">
            <div className="flex-1 space-y-1">
              <Label>Serviço</Label>
              <Select value={priceServiceId} onValueChange={setPriceServiceId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um serviço" />
                </SelectTrigger>
                <SelectContent>
                  {services.map((service) => (
                    <SelectItem key={service._id} value={service._id}>
                      {service.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-32 space-y-1">
              <Label htmlFor="price">Preço</Label>
              <Input
                id="price"
                type="number"
                min={0}
                step="0.01"
                value={priceValue}
                onChange={(e) => setPriceValue(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={saving}>
              Definir
            </Button>
          </form>

          {prices.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum preço definido.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Serviço</TableHead>
                  <TableHead>Preço</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {prices.map((p) => (
                  <TableRow key={p._id}>
                    <TableCell>{p.serviceId?.name}</TableCell>
                    <TableCell>R$ {p.price.toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      {p.serviceId && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Editar preço de ${p.serviceId.name}`}
                          onClick={() => {
                            setPriceServiceId(p.serviceId._id)
                            setPriceValue(String(p.price))
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
