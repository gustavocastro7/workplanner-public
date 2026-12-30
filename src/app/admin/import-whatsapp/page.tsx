// @vitest-environment jsdom
'use client'
import { useState, useCallback } from 'react'
import { BulkUploader, UploadedPhoto } from '@/components/bulk-uploader'

export default function AdminImportPage() {
  const [uploaded, setUploaded] = useState<UploadedPhoto[]>([])
  const [total, setTotal] = useState<number>(0)

  const handleUploadComplete = useCallback((photos: UploadedPhoto[]) => {
    setUploaded((prev) => [...prev, ...photos])
    setTotal((t) => t + photos.length)
  }, [])

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <h1 className="text-3xl font-bold mb-2">Importar fotos do WhatsApp</h1>
      <p className="text-muted-foreground mb-4">
        Arraste as fotos para cá ou clique para seleção
      </p>
      <BulkUploader
        token="dummy-token"
        accountId="dummy-account"
        onUploadComplete={handleUploadComplete}
        onProgress={() => {}}
      />
      {total > 0 && (
        <div className="mt-4 p-4 bg-secondary rounded-lg">
          <p className="font-semibold">{total} fotos carregadas</p>
        </div>
      )}
    </div>
  )
}