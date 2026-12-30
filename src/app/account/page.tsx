"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { ArrowLeft, Save } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useToast } from "@/components/ui/use-toast"

type ThemeId = "pastel" | "blue" | "carbon"

interface ThemeConfig {
  id: ThemeId
  label: string
  description: string
  bg: string
  primary: string
  accent: string
}

const THEMES: ThemeConfig[] = [
  { id: "pastel", label: "Pastel", description: "Tons suaves de lavanda, menta e rosa.", bg: "hsl(280 60% 98%)", primary: "hsl(280 50% 48%)", accent: "hsl(335 60% 94%)" },
  { id: "blue", label: "Azul", description: "Azul limpo e moderno.", bg: "hsl(210 45% 97%)", primary: "hsl(217 91% 53%)", accent: "hsl(199 80% 92%)" },
  { id: "carbon", label: "Carbono", description: "Fundo escuro com textura de fibra de carbono e acentos em laranja.", bg: "hsl(220 10% 27%)", primary: "hsl(25 95% 53%)", accent: "hsl(25 30% 20%)" },
]

function ThemeCard({ theme, isActive, onClick, disabled }: {
  theme: ThemeConfig
  isActive: boolean
  onClick: () => void
  disabled: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-full max-w-xs flex-col gap-2 rounded-lg border p-4 text-left transition-all disabled:opacity-70 ${
        isActive ? "border-primary" : "border-border hover:border-primary/50"
      }`}
    >
      <div className="flex items-center gap-3">
        <div className="relative h-10 w-10">
          <div className="absolute inset-0 rounded-full" style={{ backgroundColor: theme.primary }} />
          <div className="absolute top-2 left-2 h-4 w-4 rounded" style={{ backgroundColor: theme.accent }} />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-medium">{theme.label}</span>
            {isActive && <span className="text-xs text-muted-foreground">(atual)</span>}
          </div>
          <p className="text-xs text-muted-foreground">{theme.description}</p>
        </div>
      </div>
    </button>
  )
}

function ThemeSection({ title, description, children }: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
      </CardContent>
    </Card>
  )
}

function ChangeEmailSection() {
  const { toast } = useToast()
  const { data: session, update } = useSession()
  const [newEmail, setNewEmail] = useState("")
  const [currentPassword, setCurrentPassword] = useState("")
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/user/change-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newEmail, currentPassword }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Falha ao alterar e-mail")
      await update({ email: data.email })
      toast({ title: "E-mail atualizado com sucesso" })
      setNewEmail("")
      setCurrentPassword("")
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao atualizar e-mail" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>E-mail de acesso</CardTitle>
        <CardDescription>E-mail atual: {session?.user?.email ?? "Não informado"}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="newEmail">Novo e-mail</Label>
            <Input
              id="newEmail"
              type="email"
              autoComplete="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
              placeholder="seu@email.com"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="currentPassword">Senha atual</Label>
            <Input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? <Save className="mr-2 h-4 w-4 animate-spin" /> : null}
            {saving ? "Salvando..." : "Alterar e-mail"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

function ChangePasswordSection() {
  const { toast } = useToast()
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [saving, setSaving] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword !== confirmPassword) {
      toast({ variant: "destructive", title: "As senhas não coincidem" })
      return
    }

    setSaving(true)
    try {
      const res = await fetch("/api/user/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Falha ao alterar senha")
      toast({ title: "Senha alterada com sucesso" })
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao alterar senha" })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Alterar senha</CardTitle>
        <CardDescription>Sua senha de acesso ao sistema.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="currentPassword">Senha atual</Label>
            <Input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="newPassword">Nova senha</Label>
            <Input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
              placeholder="Mínimo 8 caracteres"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirmar nova senha</Label>
            <Input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
            />
          </div>
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? <Save className="mr-2 h-4 w-4 animate-spin" /> : null}
            {saving ? "Alterando..." : "Alterar senha"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

export default function AccountPage() {
  const router = useRouter()
  const { data: session } = useSession()
  const activeTheme = session?.user?.theme ?? "pastel"
  const [applying, setApplying] = useState<string | null>(null)

  const handleThemeSelect = async (themeId: ThemeId) => {
    if (themeId === activeTheme || applying) return
    setApplying(themeId)
    try {
      const res = await fetch("/api/user/theme", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ theme: themeId }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Falha ao atualizar tema")
    } catch (error) {
      console.error(error)
    } finally {
      setApplying(null)
    }
  }

  return (
    <div className="flex min-h-screen flex-col gap-6 px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="mr-1 h-4 w-4" />
          Voltar
        </Button>
        <div className="text-sm text-muted-foreground">
          <span className="font-medium"> conta </span>
          <span className="mx-1">•</span>
          <span className="ml-1">Configurações</span>
        </div>
      </div>

      <div className="flex flex-col gap-6">
        <ThemeSection title="Identidade visual" description="Escolha o tema de cores usado em todo o sistema.">
          {THEMES.map((theme) => (
            <ThemeCard
              key={theme.id}
              theme={theme}
              isActive={theme.id === activeTheme}
              onClick={() => handleThemeSelect(theme.id)}
              disabled={applying !== null}
            />
          ))}
        </ThemeSection>

        <ChangeEmailSection />
        <ChangePasswordSection />
      </div>
    </div>
  )
}