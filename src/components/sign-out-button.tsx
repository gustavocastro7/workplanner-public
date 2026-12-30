"use client" // uses next-auth/react's useSession() and signOut()

import Link from "next/link"
import { signOut, useSession } from "next-auth/react"

import { Button } from "@/components/ui/button"

export function SignOutButton() {
  const { data: session } = useSession()

  if (!session) return null

  return (
    <div className="ml-auto flex items-center gap-3 text-sm text-muted-foreground">
      <span className="hidden max-w-[10rem] cell-clip sm:inline">{session.user?.email}</span>
      <Link href="/account" className="hover:text-foreground">
        Minha conta
      </Link>
      <Button variant="outline" size="sm" onClick={() => signOut({ callbackUrl: "/auth/signin" })}>
        Sair
      </Button>
    </div>
  )
}
