"use client"

import { useEffect, useState } from "react"
import { ExternalLink, Copy, CheckCircle2, Eye, EyeOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Checkbox } from "@/components/ui/checkbox"


import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useToast } from "@/components/ui/use-toast"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

interface ApiKey {
  _id: string
  prefix: string
  label: string
  lastUsedAt?: string
  expiresAt?: string
  createdAt: string
}

interface WebhookEndpoint {
  _id: string
  url: string
  secret: string
  events: string[]
  isActive: boolean
  createdAt: string
}

const ALL_EVENTS = [
  "appointment.created",
  "appointment.updated",
]

function ApiKeysTab() {
  const { toast } = useToast()
  const [keys, setKeys] = useState<ApiKey[]>([])
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState("")
  const [saving, setSaving] = useState(false)
  const [newKey, setNewKey] = useState<string | null>(null)

  async function load() {
    const res = await fetch("/api/admin/api-keys")
    if (res.ok) setKeys((await res.json()).apiKeys)
  }

  useEffect(() => {
    load()
  }, [])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setNewKey(null)
    try {
      const res = await fetch("/api/admin/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to create API key")
      toast({ title: "Chave criada com sucesso" })
      setNewKey(data.key)
      setLabel("")
      load()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao criar chave" })
    } finally {
      setSaving(false)
    }
  }

  async function handleRevoke(id: string) {
    try {
      const res = await fetch(`/api/admin/api-keys/${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed to revoke key")
      toast({ title: "Chave revogada" })
      load()
    } catch (error) {
      toast({ variant: "destructive", title: "Erro ao revogar chave" })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-lg font-medium">Chaves de API</h2>
          <p className="text-sm text-muted-foreground">
            Use chaves de API para autenticar requisições na nossa API pública.
          </p>
        </div>
        <Dialog open={open} onOpenChange={(val) => { setOpen(val); if (!val) setNewKey(null) }}>
          <DialogTrigger asChild>
            <Button>Gerar Nova Chave</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nova Chave de API</DialogTitle>
            </DialogHeader>
            
            {newKey ? (
              <div className="space-y-4 py-4">
                <div className="p-4 bg-secondary text-foreground rounded-md text-sm">
                  Copie sua nova chave agora. <strong>Você não poderá vê-la novamente!</strong>
                </div>
                <div className="flex items-center space-x-2">
                  <Input readOnly value={newKey} />
                  <Button size="icon" variant="outline" onClick={() => {
                    navigator.clipboard.writeText(newKey)
                    toast({ title: "Copiado!" })
                  }}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                <DialogFooter>
                  <Button onClick={() => setOpen(false)}>Concluir</Button>
                </DialogFooter>
              </div>
            ) : (
              <form onSubmit={handleCreate} className="space-y-4 py-2">
                <div className="space-y-2">
                  <Label htmlFor="key-label">Nome da Chave</Label>
                  <Input 
                    id="key-label" 
                    placeholder="ex: Integração Zapier" 
                    value={label} 
                    onChange={(e) => setLabel(e.target.value)} 
                    required 
                  />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                  <Button type="submit" disabled={saving}>
                    {saving ? "Gerando..." : "Gerar Chave"}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Chave</TableHead>
              <TableHead>Criada em</TableHead>
              <TableHead>Último uso</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {keys.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-6 text-muted-foreground">
                  Nenhuma chave de API gerada.
                </TableCell>
              </TableRow>
            ) : keys.map(k => (
              <TableRow key={k._id}>
                <TableCell className="font-medium">{k.label}</TableCell>
                <TableCell className="font-mono text-xs">{k.prefix}********************</TableCell>
                <TableCell>{new Date(k.createdAt).toLocaleDateString()}</TableCell>
                <TableCell>{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : "Nunca"}</TableCell>
                <TableCell className="text-right">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="sm" className="text-destructive">Revogar</Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Revogar Chave</AlertDialogTitle>
                        <AlertDialogDescription>
                          Tem certeza que deseja revogar a chave <strong>{k.label}</strong>? Todas as integrações usando esta chave pararão de funcionar imediatamente.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancelar</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleRevoke(k._id)} className="bg-destructive hover:bg-destructive/90">
                          Revogar
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  )
}

function WebhooksTab() {
  const { toast } = useToast()
  const [endpoints, setEndpoints] = useState<WebhookEndpoint[]>([])
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState("")
  const [selectedEvents, setSelectedEvents] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [showSecrets, setShowSecrets] = useState<Record<string, boolean>>({})

  async function load() {
    const res = await fetch("/api/admin/webhooks")
    if (res.ok) setEndpoints((await res.json()).endpoints)
  }

  useEffect(() => {
    load()
  }, [])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/admin/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, events: selectedEvents }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to create webhook")
      toast({ title: "Webhook criado com sucesso" })
      setUrl("")
      setSelectedEvents([])
      setOpen(false)
      load()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao criar webhook" })
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/admin/webhooks/${id}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Failed to delete webhook")
      toast({ title: "Webhook removido" })
      load()
    } catch (error) {
      toast({ variant: "destructive", title: "Erro ao remover webhook" })
    }
  }
  
  function toggleEvent(evt: string) {
    setSelectedEvents(prev => 
      prev.includes(evt) ? prev.filter(e => e !== evt) : [...prev, evt]
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-lg font-medium">Webhooks</h2>
          <p className="text-sm text-muted-foreground">
            Receba notificações em tempo real sobre eventos na sua conta.
          </p>
        </div>
        <Dialog open={open} onOpenChange={(val) => { setOpen(val); if (!val) { setUrl(""); setSelectedEvents([]); } }}>
          <DialogTrigger asChild>
            <Button>Novo Webhook</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Novo Webhook</DialogTitle>
            </DialogHeader>
            
            <form onSubmit={handleCreate} className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="webhook-url">URL do Endpoint (HTTPS)</Label>
                <Input 
                  id="webhook-url" 
                  type="url"
                  placeholder="https://sua-api.com/webhooks" 
                  value={url} 
                  onChange={(e) => setUrl(e.target.value)} 
                  required 
                />
              </div>
              
              <div className="space-y-2">
                <Label>Eventos</Label>
                <div className="space-y-2 border rounded-md p-3">
                  {ALL_EVENTS.map(evt => (
                    <div key={evt} className="flex items-center space-x-2">
                      <Checkbox 
                        id={`evt-${evt}`} 
                        checked={selectedEvents.includes(evt)}
                        onCheckedChange={() => toggleEvent(evt)}
                      />
                      <label htmlFor={`evt-${evt}`} className="text-sm cursor-pointer">{evt}</label>
                    </div>
                  ))}
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                <Button type="submit" disabled={saving || selectedEvents.length === 0}>
                  {saving ? "Salvando..." : "Salvar"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {endpoints.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-10 text-center">
              <p className="text-muted-foreground mb-4">Nenhum webhook configurado.</p>
              <Button variant="outline" onClick={() => setOpen(true)}>Adicionar o primeiro</Button>
            </CardContent>
          </Card>
        ) : endpoints.map(endpoint => (
          <Card key={endpoint._id}>
            <CardHeader className="pb-3">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    {endpoint.url}
                    <Badge variant={endpoint.isActive ? "default" : "secondary"}>
                      {endpoint.isActive ? "Ativo" : "Inativo"}
                    </Badge>
                  </CardTitle>
                  <CardDescription className="mt-1">
                    Adicionado em {new Date(endpoint.createdAt).toLocaleDateString()}
                  </CardDescription>
                </div>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="ghost" size="sm" className="text-destructive">Remover</Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Remover Webhook</AlertDialogTitle>
                      <AlertDialogDescription>
                        As notificações pararão de ser enviadas para este endpoint imediatamente.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction onClick={() => handleDelete(endpoint._id)} className="bg-destructive hover:bg-destructive/90">
                        Remover
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </CardHeader>
            <CardContent className="pb-3 text-sm">
              <div className="grid grid-cols-[100px_1fr] gap-2 items-center mb-3">
                <span className="text-muted-foreground font-medium">Segredo:</span>
                <div className="flex items-center space-x-2">
                  <code className="bg-muted px-2 py-1 rounded text-xs cell-clip max-w-[200px] select-all">
                    {showSecrets[endpoint._id] ? endpoint.secret : "••••••••••••••••••••••••••••••••"}
                  </code>
                  <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setShowSecrets(p => ({...p, [endpoint._id]: !p[endpoint._id]}))}>
                    {showSecrets[endpoint._id] ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-[100px_1fr] gap-2">
                <span className="text-muted-foreground font-medium">Eventos:</span>
                <div className="flex flex-wrap gap-1">
                  {endpoint.events.map(e => (
                    <Badge key={e} variant="outline" className="text-[10px]">{e}</Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

export default function DevelopersPage() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Desenvolvedores</h1>
        <Button variant="outline" asChild size="sm">
          <a href="/admin/api-docs" target="_blank" rel="noreferrer" className="flex items-center gap-2">
            Documentação da API <ExternalLink className="h-4 w-4" />
          </a>
        </Button>
      </div>
      <Tabs defaultValue="api-keys">
        <TabsList>
          <TabsTrigger value="api-keys">Chaves de API</TabsTrigger>
          <TabsTrigger value="webhooks">Webhooks</TabsTrigger>
        </TabsList>
        <TabsContent value="api-keys" className="mt-4">
          <ApiKeysTab />
        </TabsContent>
        <TabsContent value="webhooks" className="mt-4">
          <WebhooksTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
