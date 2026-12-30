"use client"

import { useRef, useState } from "react"
import { Camera, Image, Trash2, Upload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { resizeImage } from "@/lib/image-resize"
import { useToast } from "@/components/ui/use-toast"

interface Props {
  appointmentId: string
  photos?: Array<{ url: string; thumbUrl: string; caption?: string; uploadedAt: string | Date; _id?: string }> | undefined
  onUpdate?: (() => void) | undefined
}

export function PhotoCapture({ appointmentId, photos = [], onUpdate }: Props) {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState<string | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)

  const MAX_PHOTOS = 10

  async function handleFileSelect(file: File) {
    if (!file.type.startsWith("image/")) {
      toast({ variant: "destructive", title: "Arquivo deve ser uma imagem" })
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast({ variant: "destructive", title: "Arquivo muito grande (máx 5MB)" })
      return
    }
    if (photos.length >= MAX_PHOTOS) {
      toast({ variant: "destructive", title: `Máximo ${MAX_PHOTOS} fotos` })
      return
    }

    setUploading(file.name)
    setUploadProgress(0)

    try {
      const resizedBlob = await resizeImage(file, 1200, 0.8)
      setUploadProgress(50)

      const formData = new FormData()
      formData.append("file", resizedBlob, file.name)

      const res = await fetch(`/api/provider/appointments/${appointmentId}/photos`, {
        method: "POST",
        body: formData,
      })
      setUploadProgress(90)

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Erro no upload")
      }

      setUploadProgress(100)
      toast({ title: "Foto enviada" })
      onUpdate?.()
    } catch (error) {
      toast({ variant: "destructive", title: error instanceof Error ? error.message : "Erro no upload" })
    } finally {
      setUploading(null)
      setUploadProgress(0)
    }
  }

  function handleCameraClick() {
    fileInputRef.current?.click()
  }

  function handleGalleryClick() {
    fileInputRef.current?.click()
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) handleFileSelect(file)
    if (e.target) e.target.value = ""
  }

  async function handleDelete(photoId: string, index: number) {
    if (!confirm("Excluir esta foto?")) return

    try {
      const res = await fetch(`/api/provider/appointments/${appointmentId}/photos/${photoId}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Erro ao excluir")
      toast({ title: "Foto excluída" })
      onUpdate?.()
    } catch {
      toast({ variant: "destructive", title: "Erro ao excluir" })
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={handleCameraClick} disabled={photos.length >= MAX_PHOTOS}>
          <Camera className="h-4 w-4 mr-1" />
          Tirar foto
        </Button>
        <Button variant="outline" size="sm" onClick={handleGalleryClick} disabled={photos.length >= MAX_PHOTOS}>
          <Image className="h-4 w-4 mr-1" />
          Escolher foto
        </Button>
        {photos.length > 0 && (
          <span className="text-sm text-muted-foreground self-center">
            {photos.length}/{MAX_PHOTOS}
          </span>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
      />

      {uploading && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-sm">
            <span>Enviando: {uploading}</span>
            <span>{uploadProgress}%</span>
          </div>
          <Progress value={uploadProgress} className="h-2" />
        </div>
      )}

      {photos.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((photo, index) => (
            <div key={photo._id ?? `photo-${index}`} className="relative group aspect-square">
              <img
                src={photo.thumbUrl}
                alt={photo.caption || `Foto ${index + 1}`}
                className="w-full h-full object-cover rounded-lg"
              />
              <button
                onClick={() => handleDelete(photo._id ?? `photo-${index}`, index)}
                className="absolute top-1 right-1 p-1 bg-destructive/90 text-destructive-foreground rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {photos.length === 0 && !uploading && (
        <p className="text-sm text-muted-foreground text-center py-4">Nenhuma foto adicionada</p>
      )}
    </div>
  )
}