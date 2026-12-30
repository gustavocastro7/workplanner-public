import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { resolveRole, getTenantName, NAV_CONFIG } from "@/lib/nav-config"
import { AppShell } from "@/components/shell/AppShell"
import { UserMenu } from "@/components/shell/UserMenu"

export const dynamic = "force-dynamic"

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth()
  if (!session?.user) redirect("/auth/signin?callbackUrl=/admin/dashboard")

  const role = resolveRole(session)
  const { brand, items } = NAV_CONFIG[role]
  const tenantName = getTenantName(session)

  return (
    <AppShell
      role={role}
      navItems={items}
      brand={brand}
      user={{ name: session.user.name ?? "Usuário", tenantName }}
      actions={<UserMenu />}
    >
      {children}
    </AppShell>
  )
}
