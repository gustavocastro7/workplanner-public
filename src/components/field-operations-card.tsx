"use client"

import { useState } from "react"
import { CheckCircle2, Circle, Camera, Image, MapPin, PenTool } from "lucide-react"
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible"
import { Separator } from "@/components/ui/separator"
import { GpsCheckIn } from "@/components/gps-check-in"
import { PhotoCapture } from "@/components/photo-capture"
import { SignaturePadComponent } from "@/components/signature-pad"
import { cn } from "@/lib/utils"

interface Fact {
  _id: string
  checkedInAt?: string | Date
  checkedInLocation?: { lat: number; lng: number; accuracy: number }
  photos?: Array<{ url: string; thumbUrl: string; caption?: string; uploadedAt: string | Date }> | undefined
  signature?: { data: string; signedAt: string; signedBy?: string; clientName?: string } | undefined
  locationId?: { coordinates?: { lat: number; lng: number } }
}

interface Props {
  fact: Fact
  onUpdate?: (() => void) | undefined
}

export function FieldOperationsCard({ fact, onUpdate }: Props) {
  const [isOpen, setIsOpen] = useState(false)

  const hasCheckIn = !!fact.checkedInAt
  const hasPhotos = !!fact.photos?.length
  const hasSignature = !!fact.signature

  const completedCount = [hasCheckIn, hasPhotos, hasSignature].filter(Boolean).length

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger className="w-full">
        <div className="flex items-center justify-between py-2">
          <div className="flex items-center gap-2">
            <span className="font-medium">Operações em campo</span>
            <span className={cn(
              "flex items-center gap-1 px-2 py-0.5 rounded-full text-xs",
              completedCount === 3 ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
            )}>
              {completedCount}/3
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {hasCheckIn && (
              <span className="flex items-center gap-1 text-success">
                <CheckCircle2 className="h-3 w-3" />
                Check-in
              </span>
            )}
            {hasPhotos && (
              <span className="flex items-center gap-1 text-success">
                <CheckCircle2 className="h-3 w-3" />
                {fact.photos?.length} foto(s)
              </span>
            )}
            {hasSignature && (
              <span className="flex items-center gap-1 text-success">
                <CheckCircle2 className="h-3 w-3" />
                Assinatura
              </span>
            )}
            {!hasCheckIn && !hasPhotos && !hasSignature && (
              <span className="flex items-center gap-1">
                <Circle className="h-3 w-3" />
                Nenhuma operação
              </span>
            )}
          </div>
        </div>
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-3 space-y-4 border-t">
        <div id={`field-ops-${fact._id}`} className="space-y-4">
          <div>
            <h4 className="flex items-center gap-2 text-sm font-medium mb-2">
              <MapPin className="h-4 w-4" />
              Check-in GPS
            </h4>
            <GpsCheckIn
              appointmentId={fact._id}
              locationCoordinates={fact.locationId?.coordinates}
              checkedInAt={fact.checkedInAt}
              checkedInLocation={fact.checkedInLocation}
              onCheckInComplete={onUpdate}
            />
          </div>

          <Separator />

          <div>
            <h4 className="flex items-center gap-2 text-sm font-medium mb-2">
              <Camera className="h-4 w-4" />
              Fotos
            </h4>
            <PhotoCapture
              appointmentId={fact._id}
              photos={fact.photos}
              onUpdate={onUpdate}
            />
          </div>

          <Separator />

          <div>
            <h4 className="flex items-center gap-2 text-sm font-medium mb-2">
              <PenTool className="h-4 w-4" />
              Assinatura
            </h4>
            <SignaturePadComponent
              appointmentId={fact._id}
              existingSignature={fact.signature ?? null}
              onSignatureSaved={onUpdate}
            />
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}