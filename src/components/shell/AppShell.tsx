"use client"

import { usePathname } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Sidebar } from "./Sidebar"
import { AppShellTopBar } from "./AppShellTopBar"
import { AppShellBreadcrumbs } from "./AppShellBreadcrumbs"
import { type Role, type NavItem, ROLE_LABEL, ROLE_HOME } from "@/lib/nav-config"

export { ROLE_LABEL, ROLE_HOME } from "@/lib/nav-config"

export type { NavItem } from "@/lib/nav-config"

export type AppShellProps = {
  role: Role
  navItems: NavItem[]
  brand: string
  user: { name: string; tenantName?: string | undefined }
  title?: string
  subtitle?: string
  actions?: React.ReactNode
  search?: React.ReactNode
  breadcrumbs?: { label: string; href?: string }[]
  children: React.ReactNode
}

export function AppShell({
  role,
  navItems,
  brand,
  user,
  title,
  subtitle,
  actions,
  search,
  breadcrumbs,
  children,
}: AppShellProps): React.ReactNode {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)

  const homeHref = ROLE_HOME[role]
  const currentItem = useMemo(
    () => navItems.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`)) ?? navItems[0],
    [navItems, pathname]
  )

  const effectiveTitle = useMemo(() => title ?? currentItem?.label ?? brand, [title, currentItem, brand])

  const effectiveBreadcrumbs = useMemo(
    () =>
      breadcrumbs ??
      (currentItem
        ? [
            { label: ROLE_LABEL[role], href: homeHref },
            { label: currentItem.label },
          ]
        : undefined),
    [breadcrumbs, currentItem, role, homeHref]
  )

  const backHref =
    currentItem && pathname !== currentItem.href && pathname.startsWith(`${currentItem.href}/`)
      ? currentItem.href
      : undefined

  const closeMenu = useCallback(() => {
    setMenuOpen(false)
    menuButtonRef.current?.focus()
  }, [])

  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!menuOpen) return
    document.querySelector<HTMLElement>("#app-sidebar a")?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu()
        return
      }
      if (event.key !== "Tab") return
      const links = Array.from(document.querySelectorAll<HTMLElement>("#app-sidebar a"))
      const first = links[0]
      const last = links[links.length - 1]
      if (!first || !last) return
      const active = document.activeElement
      const inside = links.some((link) => link === active)
      if (!inside || (event.shiftKey && active === first) || (!event.shiftKey && active === last)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("keydown", onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [menuOpen, closeMenu])

  return (
    <div className="app-shell">
      <Sidebar
        role={role}
        navItems={navItems}
        brand={brand}
        user={user}
        open={menuOpen}
        onNavigate={closeMenu}
      />
      {menuOpen && <div className="scrim" data-testid="sidebar-scrim" aria-hidden="true" onClick={closeMenu} />}

      <div className="app-shell-content">
        <AppShellTopBar
          title={effectiveTitle}
          subtitle={subtitle}
          actions={actions}
          search={search}
          backHref={backHref}
          menuOpen={menuOpen}
          onMenuClick={() => setMenuOpen((open) => !open)}
          menuButtonRef={menuButtonRef}
        />
        <AppShellBreadcrumbs items={effectiveBreadcrumbs} />
        <main className="flex-1 px-4 py-6 md:px-6">{children}</main>
      </div>
    </div>
  )
}
