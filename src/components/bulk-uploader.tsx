'use client'

import { useRef, useState, useCallback, useEffect } from 'react'
import { Upload, CheckCircle, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { resizeImage } from '@/lib/image-resize'
import { useToast } from '@/components/ui/use-toast'

export interface UploadedPhoto {
  url: string
  thumbUrl: string
  uploadedAt: Date
  originalName: string
}

interface BulkUploaderProps {
  token: string
  accountId: string
  onUploadComplete: (photos: UploadedPhoto[]) => void
  onProgress?: (progress: { uploaded: number; total: number; currentFile: string }) => void
}

const MAX_PHOTOS = 100
const CHUNK_SIZE = 5
const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB

export function BulkUploader({ token, accountId, onUploadComplete, onProgress }: BulkUploaderProps) {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [uploadedCount, setUploadedCount] = useState(0)
  const [totalFiles, setTotalFiles] = useState(0)
  const [completedPhotos, setCompletedPhotos] = useState<UploadedPhoto[]>([])
  const [failedFiles, setFailedFiles] = useState<string[]>([])
  const [abortControllers, setAbortControllers] = useState<AbortController[]>([])

  const UPLOAD_ENDPOINT = `https://api.cloudflare.com/client/v4/accounts/${accountId}/images/v1`

  // Cleanup abort controllers on unmount
  useEffect(() => {
    return () => {
      abortControllers.forEach(controller => controller.abort())
    }
  }, [abortControllers])

  const uploadToCloudflare = useCallback(async (blob: Blob, fileName: string, signal?: AbortSignal | null): Promise<{ url: string; thumbUrl: string }> => {
    const formData = new FormData()
    formData.append('file', blob, fileName.replace(/\.[^/.]+$/, '.webp'))
    formData.append('requireSignedURLs', 'false')

    const response = await fetch(UPLOAD_ENDPOINT, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
      body: formData,
      signal: signal ?? null,
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.errors?.[0]?.message || 'Upload failed')
    }

    const data = await response.json()
    const result = data.result
    return {
      url: result.variants[0],
      thumbUrl: result.thumbnail || result.variants[0],
    }
  }, [token])

  const handleFileSelect = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return
    if (files.length > MAX_PHOTOS) {
      toast({ variant: 'destructive', title: `Máximo ${MAX_PHOTOS} fotos permitidas` })
      return
    }

    setTotalFiles(files.length)
    setUploadedCount(0)
    setCompletedPhotos([])
    setFailedFiles([])
    setIsUploading(true)

    const filesToProcess = Array.from(files).slice(0, MAX_PHOTOS)
    const localCompletedPhotos: UploadedPhoto[] = []
    const localFailedFiles: string[] = []
    const controllers: AbortController[] = []

    for (let i = 0; i < filesToProcess.length; i += CHUNK_SIZE) {
      const chunk = filesToProcess.slice(i, i + CHUNK_SIZE)

      await Promise.all(
        chunk.map(async (file, chunkIndex) => {
          const globalIndex = i + chunkIndex

          if (file.size > MAX_FILE_SIZE) {
            toast({ variant: 'destructive', title: `${file.name}: Arquivo muito grande (máx 5MB)` })
            localFailedFiles.push(file.name)
            onProgress?.({ uploaded: globalIndex + 1, total: filesToProcess.length, currentFile: file.name })
            return
          }

          const controller = new AbortController()
          controllers.push(controller)
          setAbortControllers(prev => [...prev, controller])

          setUploading(file.name)

          try {
            const resized = await resizeImage(file, 1600, 0.75, 'image/webp')
            const { url, thumbUrl } = await uploadToCloudflare(resized, file.name, controller.signal)

            const uploadedPhoto: UploadedPhoto = {
              url,
              thumbUrl,
              uploadedAt: new Date(),
              originalName: file.name,
            }

            localCompletedPhotos.push(uploadedPhoto)
            setCompletedPhotos(prev => [...prev, uploadedPhoto])
            setUploadedCount(prev => prev + 1)
            onProgress?.({ uploaded: globalIndex + 1, total: filesToProcess.length, currentFile: file.name })
          } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') {
              return
            }
            console.error('Upload error:', error)
            toast({ variant: 'destructive', title: `Erro ao enviar ${file.name}` })
            localFailedFiles.push(file.name)
            onProgress?.({ uploaded: globalIndex + 1, total: filesToProcess.length, currentFile: file.name })
          } finally {
            setUploading(null)
          }
        })
      )
    }

    setIsUploading(false)
    setFailedFiles(localFailedFiles)
    onUploadComplete(localCompletedPhotos)
  }, [onUploadComplete, onProgress, toast, uploadToCloudflare])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files) {
      handleFileSelect(files)
    }
    e.target.value = ''
  }

  const handleRetry = useCallback(async () => {
    if (failedFiles.length === 0) return

    // Clear failed files so user can re-select them
    // Note: Files need to be re-selected via file input since we don't store File objects
    setFailedFiles([])
    toast({ title: 'Selecione os arquivos novamente para reenviar' })
  }, [failedFiles, toast])

  const progressPercent = totalFiles > 0 ? (uploadedCount / totalFiles) * 100 : 0

  return (
    <div className="space-y-4">
      <div className="border-2 border-dashed rounded-lg p-8 text-center">
        <Upload className="mx-auto h-12 w-12 mb-4 text-muted-foreground" />
        <p className="mb-2 font-semibold">Selecione fotos para enviar</p>
        <p className="text-sm text-muted-foreground mb-4">Até {MAX_PHOTOS} fotos, cada uma até 5MB</p>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
          data-testid="file-input"
          disabled={isUploading}
        />
        <Button onClick={() => fileInputRef.current?.click()} variant="outline" disabled={isUploading}>
          {isUploading ? 'Enviando...' : 'Escolher fotos'}
        </Button>
      </div>

      {(uploading || uploadedCount > 0) && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span>{uploading ? `Enviando: ${uploading}` : `Concluído: ${uploadedCount} de ${totalFiles}`}</span>
            <span>{Math.round(progressPercent)}%</span>
          </div>
          <Progress value={progressPercent} />
        </div>
      )}

      {failedFiles.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm text-destructive">
            <AlertCircle className="mr-2 h-4 w-4" />
            <span>{failedFiles.length} arquivo(s) falharam</span>
            <Button variant="ghost" size="sm" onClick={handleRetry}>
              Tentar novamente
            </Button>
          </div>
          <ul className="text-sm text-destructive max-h-32 overflow-y-auto">
            {failedFiles.map((name, index) => (
              <li key={index} className="cell-clip">{name}</li>
            ))}
          </ul>
        </div>
      )}

      {completedPhotos.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Enviadas com sucesso ({completedPhotos.length})</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {completedPhotos.map((photo, index) => (
              <div key={index} className="relative aspect-square group">
                <img
                  src={photo.thumbUrl}
                  alt={photo.originalName}
                  className="w-full h-full object-cover rounded-lg border border-border"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-black/50 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <CheckCircle className="h-8 w-8 text-green-400" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}