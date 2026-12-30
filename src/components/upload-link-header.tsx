import { Card, CardHeader, CardTitle } from '@/components/ui/card'

interface UploadLinkHeaderProps {
  clientName: string
  location: string
  date: string
  providerName: string
}

export function UploadLinkHeader({
  clientName,
  location,
  date,
  providerName,
}: UploadLinkHeaderProps) {
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle>Upload de Fotos - {clientName}</CardTitle>
      </CardHeader>
      <div className="p-4 space-y-2 text-sm">
        <p>
          <strong>Local:</strong> {location}
        </p>
        <p>
          <strong>Data:</strong> {date}
        </p>
        <p>
          <strong>Prestador:</strong> {providerName}
        </p>
      </div>
    </Card>
  )
}