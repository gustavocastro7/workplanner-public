'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { verifyUploadToken } from '@/lib/upload-token'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Loader2 } from 'lucide-react'

interface AppointmentContext {
  clientName: string
  location: string
  date: string
  providerName: string
}

interface UploadPayload {
  tenantId: string
  serviceFactId: string
  providerId: string
}

export default function UploadPage({ params }: { params: Promise<{ token: string }> }) {
  const router = useRouter()
  const [tokenValid, setTokenValid] = useState<boolean | null>(null)
  const [appointment, setAppointment] = useState<AppointmentContext | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    async function validateToken() {
      const resolvedParams = await params
      const payload: UploadPayload | null = verifyUploadToken(resolvedParams.token)
      if (!payload) {
        setTokenValid(false)
        return
      }

      setTokenValid(true)

      // Set appointment context from payload (brief allows stubs)
      setAppointment({
        clientName: `Client ${payload.tenantId}`,
        location: `Location ${payload.serviceFactId}`,
        date: new Date().toLocaleDateString('pt-BR'),
        providerName: `Provider ${payload.providerId}`,
      })
    }

    validateToken()
  }, [params])

  if (tokenValid === null) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="animate-spin h-8 w-8" />
      </div>
    )
  }

  if (!tokenValid) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Link inválido ou expirado</h1>
          <Button onClick={() => router.push('/')}>Voltar para o início</Button>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Erro ao carregar dados</h1>
          <p className="text-muted-foreground mb-4">{error}</p>
          <Button onClick={() => router.push('/')}>Voltar para o início</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="container mx-auto p-4 max-w-4xl">
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Upload de Fotos - {appointment?.clientName}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 text-sm">
            <p>
              <strong>Local:</strong> {appointment?.location}
            </p>
            <p>
              <strong>Data:</strong> {appointment?.date}
            </p>
            <p>
              <strong>Prestador:</strong> {appointment?.providerName}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="text-center p-8 border-2 border-dashed rounded-lg">
        <p className="mb-4 font-semibold">Selecione fotos para enviar</p>
        <input
          type="file"
          multiple
          accept="image/*"
          capture="environment"
          className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
        />
      </div>
    </div>
  )
}