"use client"

import { useState, useEffect } from "react"
import { MapPin, Loader2, CheckCircle2, MapPinOff, AlertTriangle } from "lucide-react"
import { haversineDistance } from "@/lib/geo"
import { useToast } from "@/components/ui/use-toast"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "@/components/ui/collapsible"

interface Props {
  appointmentId: string
  locationCoordinates?: { lat: number; lng: number } | undefined
  checkedInAt?: string | Date | undefined
  checkedInLocation?: { lat: number; lng: number; accuracy: number } | undefined
  onCheckInComplete?: (() => void) | undefined
}

export function GpsCheckIn({
  appointmentId,
  locationCoordinates,
  checkedInAt,
  checkedInLocation,
  onCheckInComplete,
}: Props) {
  const { toast } = useToast()
  const [state, setState] = useState<"idle" | "acquiring" | "in-range" | "out-of-range" | "denied" | "checked-in">(
    checkedInAt ? "checked-in" : "idle",
  )
  const [distance, setDistance] = useState<number | null>(null)

  useEffect(() => {
    if (checkedInAt) {
      setState("checked-in")
      if (checkedInLocation && locationCoordinates) {
        const d = haversineDistance(
          checkedInLocation.lat,
          checkedInLocation.lng,
          locationCoordinates.lat,
          locationCoordinates.lng,
        )
        setDistance(Math.round(d))
      }
    }
  }, [checkedInAt, checkedInLocation, locationCoordinates])

  async function handleCheckIn() {
    if (state !== "idle" && state !== "out-of-range") return
    setState("acquiring")

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords
        if (locationCoordinates) {
          const d = haversineDistance(lat, lng, locationCoordinates.lat, locationCoordinates.lng)
          setDistance(Math.round(d))
          if (d > 100) {
            setState("out-of-range")
            return
          }
        }

        try {
          const res = await fetch(`/api/provider/appointments/${appointmentId}/check-in`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lat, lng, accuracy }),
          })
          if (!res.ok) {
            const data = await res.json()
            toast({ variant: "destructive", title: data.error || "Erro no check-in" })
            setState("idle")
            return
          }
          setState("checked-in")
          toast({ title: "Check-in realizado" })
          onCheckInComplete?.()
        } catch {
          toast({ variant: "destructive", title: "Erro no check-in" })
          setState("idle")
        }
      },
      () => {
        setState("denied")
      },
      { timeout: 10000, enableHighAccuracy: true },
    )
  }

  const buttonClass = cn(
    "flex items-center justify-center gap-2 min-h-12 min-w-12 w-full transition-colors",
    state === "in-range" && "bg-success hover:bg-success/90",
    state === "out-of-range" && "bg-destructive hover:bg-destructive/90",
    state === "denied" && "bg-muted",
    state === "idle" && "bg-primary hover:bg-primary/90",
    state === "acquiring" && "bg-primary/50 cursor-wait",
    state === "checked-in" && "bg-success",
  )

  if (state === "checked-in") {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-success">
          <CheckCircle2 className="h-5 w-5" />
          <span>
            Check-in realizado às {checkedInAt ? new Date(checkedInAt).toLocaleTimeString("pt-BR") : ""}
          </span>
        </div>
        {distance !== null && (
          <p className="text-xs text-muted-foreground ml-7">Distância: {distance}m</p>
        )}
      </div>
    )
  }

  return (
    <Collapsible open={state !== "idle"} onOpenChange={(open) => !open && setState("idle")}>
      <CollapsibleTrigger className="w-full">
        <Button className={buttonClass} onClick={handleCheckIn} disabled={state === "acquiring"}>
          {state === "idle" && <MapPin className="h-4 w-4" />}
          {state === "acquiring" && <Loader2 className="h-4 w-4 animate-spin" />}
          {state === "in-range" && <CheckCircle2 className="h-4 w-4" />}
          {state === "out-of-range" && <MapPinOff className="h-4 w-4" />}
          {state === "denied" && <AlertTriangle className="h-4 w-4" />}
          <span className="capitalize">{state.replace("-", " ")}</span>
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-2 text-sm text-muted-foreground">
        {state === "acquiring" && <p>Obtendo localização...</p>}
        {state === "in-range" && distance !== null && <p>Distância: {distance}m — dentro do raio</p>}
        {state === "out-of-range" && distance !== null && <p className="text-destructive">Distância: {distance}m — muito longe do local</p>}
        {state === "denied" && <p>Permissão de localização negada</p>}
      </CollapsibleContent>
    </Collapsible>
  )
}