"use client" // next-auth/react's SessionProvider relies on React context

import { SessionProvider as NextAuthSessionProvider } from "next-auth/react"
import { LocaleProvider } from "@/lib/i18n"
import { Toaster } from "@/components/ui/toaster"

export function SessionProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextAuthSessionProvider>
      <LocaleProvider>
        {children}
        <Toaster />
      </LocaleProvider>
    </NextAuthSessionProvider>
  )
}
