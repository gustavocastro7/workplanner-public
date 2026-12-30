"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Copy, Check, ExternalLink, Loader2, X } from "lucide-react"
import type { ServiceFact } from "@/components/service-fact/types"
import { useGenerateUploadLink } from "@/hooks/use-generate-upload-link"

interface AppointmentDetailProps {
  fact: ServiceFact
  onClose: () => void
}

export function AppointmentDetail({ fact, onClose }: AppointmentDetailProps) {
  const { generatingLink, linkCopied, handleGenerateUploadLink } = useGenerateUploadLink(fact)

  const formatDate = (date: string | Date) =>
    new Date(date).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" })

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          Detalhes do agendamento
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-muted-foreground">Cliente</p>
            <p className="font-medium">{fact.clientId?.name ?? fact.clientSnapshot?.name}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Localização</p>
            <p className="font-medium">
              {fact.locationId?.name
                ? fact.locationId.name + (fact.locationId.city ? ` — ${fact.locationId.city}/${fact.locationId.state}` : "")
                : fact.locationNote || "Local a combinar"}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Provedor</p>
            <p className="font-medium">{fact.providerId?.name || fact.providerSnapshot?.name || "Sem provedor"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Data</p>
            <p className="font-medium">{formatDate(fact.date)}</p>
          </div>
          <div className="sm:col-span-2">
            <p className="text-xs text-muted-foreground">Horário</p>
            <p className="font-medium">{fact.startTime} - {fact.endTime}</p>
          </div>
        </div>

        <div className="border-t pt-4">
          <h4 className="text-sm font-medium mb-2">Ações</h4>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleGenerateUploadLink}
              disabled={generatingLink || !fact.providerId}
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
            {!fact.providerId && (
              <span className="flex items-center text-sm text-muted-foreground">
                <span className="mr-1">⚠</span> Sem provedor associado
              </span>
            )}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Este link permite que o provedor faça upload de fotos em massa para este agendamento.
            Expira em 7 dias.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}