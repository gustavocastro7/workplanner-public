"use client" // Constitution II pervasive-dashboard exception: live search, create dialog, and the client list are all interactive on this page

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Pencil } from "lucide-react"


import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useToast } from "@/components/ui/use-toast"
import { ClientFormDialog } from "@/components/admin/client-form-dialog"

interface Client {
  _id: string
  name: string
  businessName?: string
  document?: string
  email?: string
  phone?: string
  status: "active" | "inactive"
  notes?: string
}

export default function ClientsPage() {
  const { toast } = useToast()
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Client | undefined>(undefined)

  async function loadClients() {
    setLoading(true)
    try {
      const params = new URLSearchParams({ limit: "50" })
      if (search) params.set("search", search)
      const res = await fetch(`/api/admin/clients?${params.toString()}`)
      if (!res.ok) throw new Error("Failed to load clients")
      const data = await res.json()
      setClients(data.clients)
    } catch {
      toast({ variant: "destructive", title: "Erro ao carregar clientes" })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadClients()
  }, [search])

  function openCreate() {
    setEditing(undefined)
    setDialogOpen(true)
  }

  function openEdit(client: Client) {
    setEditing(client)
    setDialogOpen(true)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Clientes</h1>
        <Button onClick={openCreate}>Novo cliente</Button>
      </div>

      <Input
        placeholder="Buscar por nome, email ou documento..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="max-w-sm"
      />

      <Card>
        <CardHeader>
          <CardTitle>{clients.length} cliente(s)</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : clients.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum cliente encontrado.</p>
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
                {clients.map((client) => (
                  <TableRow key={client._id}>
                    <TableCell className="font-medium">
                      <Link href={`/admin/clients/${client._id}`} className="hover:underline">
                        {client.name}
                      </Link>
                    </TableCell>
                    <TableCell>{client.email}</TableCell>
                    <TableCell>{client.phone}</TableCell>
                    <TableCell>
                      <Badge variant={client.status === "active" ? "default" : "secondary"}>
                        {client.status === "active" ? "Ativo" : "Inativo"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Editar ${client.name}`}
                        onClick={() => openEdit(client)}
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

      <ClientFormDialog open={dialogOpen} onOpenChange={setDialogOpen} client={editing} onSaved={loadClients} />
    </div>
  )
}
