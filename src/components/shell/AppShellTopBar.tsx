"use client"

import Link from "next/link"
import type { RefObject } from "react"
import { ArrowLeft, Menu } from "lucide-react"

interface AppShellTopBarProps {
  title: string
  subtitle?: string | undefined
  actions?: React.ReactNode
  search?: React.ReactNode
  backHref?: string | undefined
  menuOpen: boolean
  onMenuClick: () => void
  menuButtonRef: RefObject<HTMLButtonElement>
}

export function AppShellTopBar({
  title,
  subtitle,
  actions,
  search,
  backHref,
  menuOpen,
  onMenuClick,
  menuButtonRef,
}: AppShellTopBarProps) {
  return (
    <header className="top-bar border-b px-4 md:px-6">
      <div className="top-bar-left">
        <button
          ref={menuButtonRef}
          type="button"
          className="btn ghost menu-toggle h-8 px-2"
          aria-label="Menu"
          aria-expanded={menuOpen}
          aria-controls="app-sidebar"
          onClick={onMenuClick}
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>
        {backHref && (
          <Link href={backHref} className="btn ghost h-8 px-2" aria-label="Voltar" title="Voltar">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
        )}
        <div className="title-row mb-0">
          <div>
            <h1>{title}</h1>
            {subtitle && <p className="sub">{subtitle}</p>}
          </div>
        </div>
      </div>
      <div className="top-bar-right">
        {search && (
          <div className="search-wrapper">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
              className="h-4 w-4"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="M21 21l-4.35-4.35" />
            </svg>
            <input type="search" className="search-input" placeholder="Buscar..." aria-label="Buscar" />
          </div>
        )}
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}
