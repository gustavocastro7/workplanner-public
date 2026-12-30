// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"

const nav = vi.hoisted(() => ({ pathname: "/admin/dashboard", back: vi.fn() }))

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ back: nav.back, push: vi.fn(), replace: vi.fn() }),
}))

import { AppShell, type NavItem } from "@/components/shell/AppShell"

const NAV: NavItem[] = [
  { href: "/admin/dashboard", label: "Dashboard", icon: "LayoutDashboard", group: "Dia a dia" },
  { href: "/admin/clients", label: "Clientes", icon: "Users", group: "Dia a dia" },
  { href: "/admin/settings", label: "Configurações", icon: "Settings", group: "Configuração" },
]

const SINGLE: NavItem[] = [{ href: "/provider", label: "Minha Agenda", icon: "Calendar", group: "Principal" }]

function shell(items: NavItem[] = NAV) {
  return (
    <AppShell role="admin" navItems={items} brand="WorkPlanner" user={{ name: "Ada Lovelace", tenantName: "Acme" }}>
      <p>page</p>
    </AppShell>
  )
}

const sidebar = () => document.getElementById("app-sidebar") as HTMLElement
const menuButton = () => screen.getByRole("button", { name: "Menu" })

beforeEach(() => {
  nav.pathname = "/admin/dashboard"
  nav.back.mockClear()
})

describe("mobile drawer", () => {
  it("starts closed", () => {
    render(shell())
    expect(sidebar()).not.toHaveClass("open")
    expect(menuButton()).toHaveAttribute("aria-expanded", "false")
    expect(menuButton()).toHaveAttribute("aria-controls", "app-sidebar")
  })

  it("opens with the menu button", () => {
    render(shell())
    fireEvent.click(menuButton())
    expect(sidebar()).toHaveClass("open")
    expect(menuButton()).toHaveAttribute("aria-expanded", "true")
  })

  it("moves focus to the first menu link when opened", () => {
    render(shell())
    fireEvent.click(menuButton())
    const first = sidebar().querySelector("a") as HTMLElement
    expect(document.activeElement).toBe(first)
  })

  it("closes with Escape and returns focus to the menu button", () => {
    render(shell())
    fireEvent.click(menuButton())
    fireEvent.keyDown(document, { key: "Escape" })
    expect(sidebar()).not.toHaveClass("open")
    expect(document.activeElement).toBe(menuButton())
  })

  it("never navigates back on Escape, closed or open", () => {
    const historyBack = vi.spyOn(window.history, "back")
    const urlBefore = window.location.href
    render(shell())
    fireEvent.keyDown(document, { key: "Escape" })
    fireEvent.click(menuButton())
    fireEvent.keyDown(document, { key: "Escape" })
    expect(nav.back).not.toHaveBeenCalled()
    expect(historyBack).not.toHaveBeenCalled()
    expect(window.location.href).toBe(urlBefore)
    historyBack.mockRestore()
  })

  it("traps Tab inside the open drawer", () => {
    render(shell())
    fireEvent.click(menuButton())
    const links = Array.from(sidebar().querySelectorAll("a")) as HTMLElement[]
    const first = links[0]
    const last = links[links.length - 1]
    last.focus()
    fireEvent.keyDown(document, { key: "Tab" })
    expect(document.activeElement).toBe(first)
    first.focus()
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true })
    expect(document.activeElement).toBe(last)
  })

  it("pulls focus back into the drawer when Tab starts outside it", () => {
    render(shell())
    fireEvent.click(menuButton())
    menuButton().focus()
    fireEvent.keyDown(document, { key: "Tab" })
    expect(sidebar().contains(document.activeElement)).toBe(true)
  })

  it("locks body scroll while open and restores it on close", () => {
    render(shell())
    expect(document.body.style.overflow).toBe("")
    fireEvent.click(menuButton())
    expect(document.body.style.overflow).toBe("hidden")
    fireEvent.keyDown(document, { key: "Escape" })
    expect(document.body.style.overflow).toBe("")
  })

  it("exposes dialog semantics only while open", () => {
    render(shell())
    expect(sidebar()).not.toHaveAttribute("role")
    fireEvent.click(menuButton())
    expect(sidebar()).toHaveAttribute("role", "dialog")
    expect(sidebar()).toHaveAttribute("aria-modal", "true")
  })

  it("does not wrap the primary nav in a complementary landmark", () => {
    render(shell())
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
  })

  it("closes when the scrim is clicked", () => {
    render(shell())
    fireEvent.click(menuButton())
    fireEvent.click(screen.getByTestId("sidebar-scrim"))
    expect(sidebar()).not.toHaveClass("open")
  })

  it("closes when the route changes", () => {
    const { rerender } = render(shell())
    fireEvent.click(menuButton())
    expect(sidebar()).toHaveClass("open")
    nav.pathname = "/admin/clients"
    rerender(shell())
    expect(sidebar()).not.toHaveClass("open")
  })

  it("has no scrim while closed", () => {
    render(shell())
    expect(screen.queryByTestId("sidebar-scrim")).not.toBeInTheDocument()
  })
})

describe("sidebar content", () => {
  it("shows group labels when there are several groups", () => {
    render(shell())
    expect(screen.getByText("Dia a dia")).toBeInTheDocument()
    expect(screen.getByText("Configuração")).toBeInTheDocument()
  })

  it("hides the group label when there is a single group", () => {
    render(shell(SINGLE))
    expect(screen.queryByText("Principal")).not.toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Minha Agenda" })).toBeInTheDocument()
  })

  it("shows the user and tenant in the account footer linking to /account", () => {
    render(shell())
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument()
    expect(screen.getByText("Acme")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /ada lovelace/i })).toHaveAttribute("href", "/account")
  })
})

describe("back link", () => {
  it("points a nested route to its parent menu item", () => {
    nav.pathname = "/admin/clients/42"
    render(shell())
    expect(screen.getByRole("link", { name: "Voltar" })).toHaveAttribute("href", "/admin/clients")
  })

  it("is absent on a top-level route", () => {
    nav.pathname = "/admin/clients"
    render(shell())
    expect(screen.queryByRole("link", { name: "Voltar" })).not.toBeInTheDocument()
  })

  it("is absent on the role root that has no menu item", () => {
    nav.pathname = "/admin"
    render(shell())
    expect(screen.queryByRole("link", { name: "Voltar" })).not.toBeInTheDocument()
  })
})
