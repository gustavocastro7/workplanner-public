"use client"

import Link from "next/link"
import type { ICON_MAP, IconName } from "@/lib/icon-map"

type MappedNavItem = { href: string; label: string; Icon: (typeof ICON_MAP)[IconName] }

interface NavLinksProps {
  items: MappedNavItem[]
  pathname: string
  onNavigate?: (() => void) | undefined
}

export function NavLinks({ items, pathname, onNavigate }: NavLinksProps) {
  return (
    <>
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
        return (
          <Link
            key={item.href}
            href={item.href}
            className="nav-item"
            aria-current={active ? "page" : undefined}
            {...(onNavigate ? { onClick: onNavigate } : {})}
          >
            <item.Icon aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        )
      })}
    </>
  )
}
