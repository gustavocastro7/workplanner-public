"use client"

import Link from "next/link"

interface AppShellBreadcrumbsProps {
  items?: { label: string; href?: string }[] | undefined
}

export function AppShellBreadcrumbs({ items }: AppShellBreadcrumbsProps) {
  if (!items || items.length === 0) return null

  return (
    <nav
      className="breadcrumb flex items-center gap-2 flex-wrap"
      style={{
        padding: "8px 24px",
        borderBottom: "1px solid var(--border)",
        fontSize: "var(--fs-small)",
        color: "var(--muted)",
      }}
      aria-label="Trilha de navegação"
    >
      {items.map((item, i) => (
        <span key={`${item.label}-${i}`} className="flex items-center gap-2">
          {i > 0 && (
            <span style={{ color: "var(--faint)" }}>/</span>
          )}
          {item.href ? (
            <Link href={item.href} style={{ color: "var(--muted)" }}>
              {item.label}
            </Link>
          ) : (
            <span style={{ color: "var(--text)", fontWeight: 500 }}>{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}