"use client"

import { useRef, useEffect, useState } from "react"
import SignaturePad from "signature_pad"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Trash2, Check } from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface Props {
  appointmentId: string
  existingSignature?: { data: string; signedAt: string; signedBy?: string; clientName?: string } | null
  onSignatureSaved?: (() => void) | undefined
}

export function SignaturePadComponent({
  appointmentId,
  existingSignature,
  onSignatureSaved,
}: Props) {
  const { toast } = useToast()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const padRef = useRef<SignaturePad | null>(null)
  const [clientName, setClientName] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!canvasRef.current) return
    padRef.current = new SignaturePad(canvasRef.current, {
      minWidth: 1.5,
      maxWidth: 2.5,
      penColor: "#1a1a1a",
      backgroundColor: "transparent",
    })

    const handleResize = () => {
      if (!padRef.current || !canvasRef.current) return
      const ratio = Math.max(window.devicePixelRatio || 1, 1)
      canvasRef.current.width = canvasRef.current.offsetWidth * ratio
      canvasRef.current.height = canvasRef.current.offsetHeight * ratio
      canvasRef.current.getContext("2d")!.scale(ratio, ratio)
      padRef.current.clear()
    }

    handleResize()
    window.addEventListener("resize", handleResize)
    return () => {
      window.removeEventListener("resize", handleResize)
      padRef.current?.off()
    }
  }, [])

  if (existingSignature) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Check className="h-5 w-5 text-success" />
          <span className="font-medium">Assinatura capturada</span>
          {existingSignature.clientName && (
            <span className="text-sm text-muted-foreground">— {existingSignature.clientName}</span>
          )}
          <span className="text-xs text-muted-foreground">
            {new Date(existingSignature.signedAt).toLocaleString("pt-BR")}
          </span>
        </div>
        <img
          src={existingSignature.data}
          alt="Assinatura"
          className="max-h-40 w-auto rounded border bg-white"
        />
      </div>
    )
  }

  async function handleSave() {
    if (!padRef.current || padRef.current.isEmpty()) {
      toast({ variant: "destructive", title: "Assinatura vazia" })
      return
    }

    setSaving(true)
    try {
      const dataUrl = padRef.current.toDataURL("image/png")
      const res = await fetch(`/api/provider/appointments/${appointmentId}/signature`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signatureData: dataUrl, clientName: clientName || undefined }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Erro ao salvar assinatura")
      }
      toast({ title: "Assinatura salva" })
      onSignatureSaved?.()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao salvar" })
    } finally {
      setSaving(false)
    }
  }

  function handleClear() {
    padRef.current?.clear()
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium">Nome de quem assina (opcional)</label>
        <Input
          value={clientName}
          onChange={(e) => setClientName(e.target.value)}
          placeholder="Nome do cliente"
        />
      </div>
      <div className="relative">
        <canvas
          ref={canvasRef}
          className="w-full h-40 bg-white border border-border rounded-lg touch-none"
        />
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={handleClear} disabled={saving}>
          <Trash2 className="h-4 w-4 mr-1" />
          Limpar
        </Button>
        <Button onClick={handleSave} disabled={saving}>
          <Check className="h-4 w-4 mr-1" />
          {saving ? "Salvando..." : "Confirmar assinatura"}
        </Button>
      </div>
    </div>
  )
}