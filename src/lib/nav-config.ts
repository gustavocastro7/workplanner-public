import { type IconName } from "./icon-map"

export type Role = "admin" | "provider" | "owner" | "superadmin"

export interface NavItem {
  href: string
  label: string
  icon: IconName
  group: string
}

export function groupNavItems<T extends { group: string }>(items: T[]): { label: string; items: T[] }[] {
  const groups: { label: string; items: T[] }[] = []
  for (const item of items) {
    const found = groups.find((g) => g.label === item.group)
    if (found) found.items.push(item)
    else groups.push({ label: item.group, items: [item] })
  }
  return groups
}

export const ROLE_LABEL: Record<Role, string> = {
  admin: "Admin",
  provider: "Prestador",
  owner: "Proprietário",
  superadmin: "Super Admin",
}

export const ROLE_HOME: Record<Role, string> = {
  admin: "/admin/dashboard",
  provider: "/provider",
  owner: "/owner",
  superadmin: "/superadmin",
}

export const NAV_CONFIG: Record<Role, { brand: string; items: NavItem[] }> = {
  admin: {
    brand: "WorkPlanner",
    items: [
      { href: "/admin/dashboard", label: "Dashboard", icon: "LayoutDashboard", group: "Dia a dia" },
      { href: "/admin/agenda", label: "Agenda", icon: "Calendar", group: "Dia a dia" },
      { href: "/admin/clients", label: "Clientes", icon: "Users", group: "Dia a dia" },
      { href: "/admin/reports", label: "Relatórios", icon: "FileText", group: "Análise" },
      // Prestadores e Serviços são abas de /admin/settings; apontar o menu para
      // rotas inexistentes (/admin/providers, /admin/services) levava a 404.
      { href: "/admin/settings", label: "Serviços & Prestadores", icon: "Settings", group: "Configuração" },
      { href: "/admin/developers", label: "Developers", icon: "Code", group: "Configuração" },
      { href: "/admin/api-docs", label: "API Docs", icon: "BookOpen", group: "Configuração" },
      { href: "/admin/import-whatsapp", label: "Importar WhatsApp", icon: "MessageSquare", group: "Configuração" },
    ],
  },
  provider: {
    brand: "WorkPlanner",
    items: [{ href: "/provider", label: "Minha Agenda", icon: "Calendar", group: "Principal" }],
  },
  owner: {
    brand: "WorkPlanner",
    items: [{ href: "/owner", label: "Minhas Localizações", icon: "MapPin", group: "Principal" }],
  },
  superadmin: {
    brand: "WorkPlanner",
    items: [
      { href: "/superadmin", label: "Empresas", icon: "Building2", group: "Principal" },
      // /superadmin/metrics ainda não existe; mantê-lo no menu gerava 404.
    ],
  },
}

// Shape shared by the Auth.js session used in layouts. Kept structural so the
// helpers can also be exercised with plain objects in tests.
export type SessionLike = {
  user?:
    | {
        roles?: { role: string; tenantId?: string | undefined }[] | undefined
        activeTenant?: string | undefined
        tenant?: { name?: string | undefined } | undefined
      }
    | null
    | undefined
}

// resolveRole determines the user's role from session data
// Priority: superadmin > activeTenant role > "admin"
export function resolveRole(session: SessionLike): Role {
  if (!session?.user) return "admin"
  const user = session.user
  const isSuper = user.roles?.some((r) => r.role === "superadmin")
  if (isSuper) return "superadmin"
  const activeTenant = user.roles?.find((r) => r.tenantId === user.activeTenant)
  const role = activeTenant?.role
  return role === "admin" || role === "provider" || role === "owner" || role === "superadmin" ? role : "admin"
}

// getTenantName extracts the tenant name from session
export function getTenantName(session: SessionLike): string | undefined {
  if (!session?.user?.tenant?.name) return undefined
  return session.user.tenant.name
}