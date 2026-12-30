"use client"

import { useState } from "react"
import { useToast } from "@/components/ui/use-toast"
import type { ServiceFact } from "@/components/service-fact/types"

export function useGenerateUploadLink(fact: ServiceFact | null) {
  const { toast } = useToast()
  const [generatingLink, setGeneratingLink] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)

  async function handleGenerateUploadLink() {
    if (!fact?.providerId) return
    setGeneratingLink(true)
    setLinkCopied(false)
    try {
      const res = await fetch(`/api/admin/appointments/${fact._id}/upload-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to generate link")

      await navigator.clipboard.writeText(data.URL)
      setLinkCopied(true)
      toast({ title: "Link de upload copiado para a área de transferência" })
      setTimeout(() => setLinkCopied(false), 2000)
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro ao gerar link" })
    } finally {
      setGeneratingLink(false)
    }
  }

  return { generatingLink, linkCopied, handleGenerateUploadLink }
}