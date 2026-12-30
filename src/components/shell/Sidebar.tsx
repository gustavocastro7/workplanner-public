"use client"

import Link from "next/link"
import { useMemo } from "react"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { NavLinks } from "./NavLinks"
import { groupNavItems, ROLE_HOME, type NavItem, type Role } from "@/lib/nav-config"
import { ICON_MAP } from "@/lib/icon-map"

interface SidebarProps {
  role: Role
  navItems: NavItem[]
  brand: string
  user: { name: string; tenantName?: string | undefined }
  open: boolean
  onNavigate: () => void
}

export function Sidebar({ role, navItems, brand, user, open, onNavigate }: SidebarProps) {
  const pathname = usePathname()
  const groups = useMemo(
    () => groupNavItems(navItems.map((item) => ({ ...item, Icon: ICON_MAP[item.icon] }))),
    [navItems]
  )
  const showLabels = groups.length > 1

  return (
    <div
      id="app-sidebar"
      className={cn("sidebar", open && "open")}
      aria-label="Menu lateral"
      {...(open ? { role: "dialog", "aria-modal": true } : {})}
    >
      <Link href={ROLE_HOME[role]} className="sidebar-brand" aria-label={`${brand} — início`} onClick={onNavigate}>
        <span className="brand-mark" aria-hidden="true">
          {brand.charAt(0)}
        </span>
        <span>{brand}</span>
      </Link>

      <nav aria-label="Navegação principal" className="sidebar-nav">
        {groups.map((group) => (
          <div key={group.label} className="nav-group">
            {showLabels && <p className="group-label">{group.label}</p>}
            <NavLinks items={group.items} pathname={pathname} onNavigate={onNavigate} />
          </div>
        ))}
      </nav>

      
    </div>
  )
}
