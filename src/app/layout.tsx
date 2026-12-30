import type { Metadata } from "next"
import "./globals.css"
import { SessionProvider } from "@/components/providers/session-provider"

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "WorkPlanner",
  description: "Organize agendas, clientes e equipes em um só lugar.",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en-US" data-theme="pastel">
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  )
}