"use client" // uses next-auth/react's useSession() and manages fetched workspace list

import { useEffect, useState } from "react"
import { useSession } from "next-auth/react"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface Workspace {
  tenantId: string
  role: string
  name: string
}

export function WorkspaceSwitcher() {
  const { data: session, update } = useSession()
  const [workspaces, setWorkspaces] = useState<Workspace[]>([])

  useEffect(() => {
    fetch("/api/user/tenants")
      .then((res) => (res.ok ? res.json() : { workspaces: [] }))
      .then((data) => setWorkspaces(data.workspaces))
  }, [])

  if (workspaces.length <= 1) return null

  async function handleSwitch(tenantId: string) {
    await fetch("/api/user/switch-tenant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenantId }),
    })
    await update({ activeTenant: tenantId })
    window.location.reload()
  }

  return (
    <Select value={session?.user?.activeTenant || ""} onValueChange={handleSwitch}>
      <SelectTrigger className="w-48">
        <SelectValue placeholder="Workspace" />
      </SelectTrigger>
      <SelectContent>
        {workspaces.map((w) => (
          <SelectItem key={w.tenantId} value={w.tenantId}>
            {w.name} ({w.role})
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
