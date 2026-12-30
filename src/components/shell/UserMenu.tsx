"use client" // Radix dropdown + signOut, cannot be a Server Component

import Link from "next/link"
import { signOut, useSession } from "next-auth/react"
import { LogOut, User, RefreshCw } from "lucide-react"

import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { useVersion } from "@/hooks/use-version"

export function UserMenu() {
  const { data: session } = useSession()
  const { version } = useVersion()
  if (!session?.user) return null

  const name = session.user.name ?? "Usuário"
  const email = session.user.email ?? ""
  const initial = name?.charAt(0)?.toUpperCase() || "?"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full" aria-label="Menu do usuário">
          <Avatar className="h-8 w-8">
            <AvatarFallback className="text-xs">{initial}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <div className="flex flex-col">
            <span className="cell-clip text-sm font-medium">{name}</span>
            <span className="cell-clip text-xs text-muted-foreground">{email}</span>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/account" className="flex cursor-pointer items-center">
            <User className="mr-2 h-4 w-4" />
            Minha conta
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="flex cursor-pointer items-center justify-between">
          <span className="flex items-center">
            <RefreshCw className="mr-2 h-4 w-4" />
            Versão
          </span>
          <span className="text-xs text-muted-foreground">{version}</span>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onClick={() => signOut({ callbackUrl: "/auth/signin" })}
        >
          <LogOut className="mr-2 h-4 w-4" />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}