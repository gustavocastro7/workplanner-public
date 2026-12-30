"use client"

import { createContext, useContext, useState, useCallback, useEffect, type ReactNode } from "react"

const STRINGS = {
  "pt-BR": {
    "field.checkIn": "Fazer check-in",
    "field.checkingIn": "Obtendo localiza\u00E7\u00E3o...",
    "field.checkedIn": "Check-in realizado",
    "field.checkInAt": "Check-in \u00E0s",
    "field.distance": "dist\u00E2ncia",
    "field.tooFar": "Muito longe do local",
    "field.gpsUnavailable": "GPS indispon\u00EDvel",
    "field.gpsDenied": "Permiss\u00E3o de localiza\u00E7\u00E3o negada",
    "field.takePhoto": "Tirar foto",
    "field.choosePhoto": "Escolher foto",
    "field.photos": "Fotos",
    "field.photoCount": "{n}/{max}",
    "field.noPhotos": "Nenhuma foto adicionada",
    "field.deletePhoto": "Excluir foto",
    "field.uploadProgress": "Enviando...",
    "field.signature": "Assinatura",
    "field.clearSignature": "Limpar",
    "field.confirmSignature": "Confirmar assinatura",
    "field.signerName": "Nome de quem assina",
    "field.signatureSaved": "Assinatura salva",
    "field.access": "Acessar",
    "field.clearFilters": "Limpar filtros",
    "field.exportDownload": "Baixar",
    "field.fieldOps": "Opera\u00E7\u00F5es em campo",
    "field.offline": "Sem conex\u00E3o",
    "field.installApp": "Instalar app",
  },
  "en-US": {
    "field.checkIn": "Check in",
    "field.checkingIn": "Getting location...",
    "field.checkedIn": "Checked in",
    "field.checkInAt": "Checked in at",
    "field.distance": "distance",
    "field.tooFar": "Too far from location",
    "field.gpsUnavailable": "GPS unavailable",
    "field.gpsDenied": "Location permission denied",
    "field.takePhoto": "Take photo",
    "field.choosePhoto": "Choose photo",
    "field.photos": "Photos",
    "field.photoCount": "{n}/{max}",
    "field.noPhotos": "No photos added",
    "field.deletePhoto": "Delete photo",
    "field.uploadProgress": "Uploading...",
    "field.signature": "Signature",
    "field.clearSignature": "Clear",
    "field.confirmSignature": "Confirm signature",
    "field.signerName": "Signer name",
    "field.signatureSaved": "Signature saved",
    "field.access": "Access",
    "field.clearFilters": "Clear filters",
    "field.exportDownload": "Download",
    "field.fieldOps": "Field operations",
    "field.offline": "Offline",
    "field.installApp": "Install app",
  },
} as const

export type Locale = keyof typeof STRINGS
type StringKey = string

const LocaleContext = createContext<{
  locale: Locale
  setLocale: (l: Locale) => void
  t: (key: StringKey, vars?: Record<string, string | number>) => string
}>({
  locale: "pt-BR",
  setLocale: () => {},
  t: (key) => key,
})

export function LocaleProvider({ children }: { children: ReactNode }) {
  // English is the default; the user can switch to Portuguese in the header.
  const [locale, setLocaleState] = useState<Locale>("en-US")

  useEffect(() => {
    const saved = localStorage.getItem("sf-lang") as Locale | null
    if (saved && (saved === "pt-BR" || saved === "en-US")) {
      setLocaleState(saved)
      document.documentElement.lang = saved
    } else {
      document.documentElement.lang = "en-US"
    }
  }, [])

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l)
    localStorage.setItem("sf-lang", l)
    document.documentElement.lang = l
  }, [])

  const t = useCallback(
    (key: StringKey, vars?: Record<string, string | number>) => {
      const strings = STRINGS as Record<Locale, Record<string, string>>
      let str = strings[locale][key] ?? strings["pt-BR"][key] ?? key
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          str = str.replace(`{${k}}`, String(v))
        }
      }
      return str
    },
    [locale],
  )

  return (
    <LocaleContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LocaleContext.Provider>
  )
}

export function useLocale() {
  return useContext(LocaleContext)
}