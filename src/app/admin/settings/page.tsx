"use client" // Constitution II pervasive-dashboard exception: services/providers tabs, create dialogs, and provider actions span this whole page

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"


import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useToast } from "@/components/ui/use-toast"
import { Pencil } from "lucide-react"
import { ServiceFormDialog } from "@/components/admin/service-form-dialog"

interface Service {
  _id: string
  name: string
  category: string
  description?: string
  estimatedDuration: number
  defaultPrice: number
  isActive: boolean
  requiresLocation?: boolean
}

interface Category {
  _id: string
  name: string
}

interface Provider {
  _id: string
  name: string
  document?: string
  email?: string
  phone?: string
  isActive: boolean
  userId?: string
}

const EMPTY_PROVIDER = { name: "", document: "", email: "", phone: "", pixKey: "" }
const EMPTY_LINK_FORM = { email: "", password: "" }

function ServicesTab() {
  const [services, setServices] = useState<Service[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Service | undefined>(undefined)

  async function load() {
    const [servicesRes, categoriesRes] = await Promise.all([
      fetch("/api/admin/services?limit=100"),
      fetch("/api/admin/categories"),
    ])
    if (servicesRes.ok) setServices((await servicesRes.json()).services)
    if (categoriesRes.ok) setCategories((await categoriesRes.json()).categories)
  }

  useEffect(() => {
    load()
  }, [])

  return (
    <>
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{services.length} serviço(s)</CardTitle>
        <Button
          size="sm"
          onClick={() => {
            setEditing(undefined)
            setDialogOpen(true)
          }}
        >
          Novo serviço
        </Button>
      </CardHeader>
      <CardContent>
        {services.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum serviço cadastrado.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Duração</TableHead>
                <TableHead>Valor padrão</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {services.map((s) => (
                <TableRow key={s._id}>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>{s.category}</TableCell>
                  <TableCell>{s.estimatedDuration} min</TableCell>
                  <TableCell>R$ {(s.defaultPrice ?? 0).toFixed(2)}</TableCell>
                  <TableCell>
                    <Badge variant={s.isActive ? "default" : "secondary"}>{s.isActive ? "Ativo" : "Inativo"}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${s.name}`}
                      onClick={() => {
                        setEditing(s)
                        setDialogOpen(true)
                      }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
    <ServiceFormDialog open={dialogOpen} onOpenChange={setDialogOpen} service={editing} categories={categories} onSaved={load} />
    </>
  )
}

function CategoriesTab() {
  const { toast } = useToast()
  const [categories, setCategories] = useState<Category[]>([])
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [saving, setSaving] = useState(false)

  async function load() {
    const res = await fetch("/api/admin/categories")
    if (res.ok) setCategories((await res.json()).categories)
  }

  useEffect(() => {
    load()
  }, [])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to create category")
      toast({ title: "Categoria criada com sucesso" })
      setName("")
      setOpen(false)
      load()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao criar categoria" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{categories.length} categoria(s)</CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">Nova categoria</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nova categoria</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="cat-name">Nome</Label>
                <Input id="cat-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={saving}>
                  {saving ? "Salvando..." : "Salvar"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {categories.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma categoria cadastrada.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((c) => (
                <TableRow key={c._id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  )
}

function ProvidersTab() {
  const { toast } = useToast()
  const [providers, setProviders] = useState<Provider[]>([])
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_PROVIDER)
  const [saving, setSaving] = useState(false)
  const [linkTarget, setLinkTarget] = useState<Provider | null>(null)
  const [linkForm, setLinkForm] = useState(EMPTY_LINK_FORM)
  const [linking, setLinking] = useState(false)

  async function load() {
    const res = await fetch("/api/admin/providers?limit=100")
    if (res.ok) setProviders((await res.json()).providers)
  }

  useEffect(() => {
    load()
  }, [])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/admin/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to create provider")
      toast({ title: "Provedor criado com sucesso" })
      setForm(EMPTY_PROVIDER)
      setOpen(false)
      load()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao criar provedor" })
    } finally {
      setSaving(false)
    }
  }

  async function handleToggleActive(provider: Provider) {
    try {
      const res = await fetch(`/api/admin/providers/${provider._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...provider, isActive: !provider.isActive }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to update provider")
      if (!provider.isActive === false && data.unlinkedAppointments > 0) {
        toast({
          title: "Provedor desativado",
          description: `${data.unlinkedAppointments} agendamento(s) futuro(s) ficaram sem provedor.`,
        })
      } else {
        toast({ title: provider.isActive ? "Provedor desativado" : "Provedor reativado" })
      }
      load()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao atualizar provedor" })
    }
  }

  async function handleLinkUser(e: React.FormEvent) {
    e.preventDefault()
    if (!linkTarget) return
    setLinking(true)
    try {
      const res = await fetch(`/api/admin/providers/${linkTarget._id}/link-user`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: linkTarget.name, ...linkForm }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to link user")
      toast({ title: data.created ? "Usuário criado e vinculado" : "Usuário existente vinculado" })
      setLinkTarget(null)
      setLinkForm(EMPTY_LINK_FORM)
      load()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao vincular usuário" })
    } finally {
      setLinking(false)
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle>{providers.length} provedor(es)</CardTitle>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">Novo provedor</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Novo provedor</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="prv-name">Nome</Label>
                <Input id="prv-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="prv-document">Documento</Label>
                <Input
                  id="prv-document"
                  value={form.document}
                  onChange={(e) => setForm({ ...form, document: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="prv-email">Email</Label>
                <Input
                  id="prv-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="prv-phone">Telefone</Label>
                <Input id="prv-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="prv-pix">Chave PIX</Label>
                <Input id="prv-pix" value={form.pixKey} onChange={(e) => setForm({ ...form, pixKey: e.target.value })} />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={saving}>
                  {saving ? "Salvando..." : "Salvar"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {providers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum provedor cadastrado.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Telefone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {providers.map((p) => (
                <TableRow key={p._id}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell>{p.email}</TableCell>
                  <TableCell>{p.phone}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Badge variant={p.isActive ? "default" : "secondary"}>{p.isActive ? "Ativo" : "Inativo"}</Badge>
                      <Badge variant={p.userId ? "default" : "outline"}>{p.userId ? "Login vinculado" : "Sem login"}</Badge>
                    </div>
                  </TableCell>
                  <TableCell className="text-right space-x-2">
                    {!p.userId && (
                      <Button variant="ghost" size="sm" onClick={() => setLinkTarget(p)}>
                        Vincular usuário
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" onClick={() => handleToggleActive(p)}>
                      {p.isActive ? "Desativar" : "Reativar"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={!!linkTarget} onOpenChange={(open) => !open && setLinkTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vincular usuário — {linkTarget?.name}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleLinkUser} className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Informe o email. Se já existir uma conta, ela será vinculada como provedor nesta empresa; caso contrário,
              informe uma senha para criar uma conta nova.
            </p>
            <div className="space-y-1">
              <Label htmlFor="link-email">Email</Label>
              <Input
                id="link-email"
                type="email"
                value={linkForm.email}
                onChange={(e) => setLinkForm({ ...linkForm, email: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="link-password">Senha (só para conta nova)</Label>
              <Input
                id="link-password"
                type="password"
                value={linkForm.password}
                onChange={(e) => setLinkForm({ ...linkForm, password: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="submit" disabled={linking}>
                {linking ? "Vinculando..." : "Vincular"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Serviços e Provedores</h1>
      <Tabs defaultValue="services">
        <TabsList>
          <TabsTrigger value="services">Serviços</TabsTrigger>
          <TabsTrigger value="categories">Categorias</TabsTrigger>
          <TabsTrigger value="providers">Provedores</TabsTrigger>
        </TabsList>
        <TabsContent value="services">
          <ServicesTab />
        </TabsContent>
        <TabsContent value="categories">
          <CategoriesTab />
        </TabsContent>
        <TabsContent value="providers">
          <ProvidersTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
