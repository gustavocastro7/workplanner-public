import { describe, it, expect } from "vitest"
import { existsSync } from "node:fs"
import path from "node:path"
import { NAV_CONFIG, groupNavItems, type Role } from "@/lib/nav-config"

describe("groupNavItems", () => {
  it("groups by label keeping first-appearance order", () => {
    const items = [
      { href: "/a", group: "G1" },
      { href: "/b", group: "G2" },
      { href: "/c", group: "G1" },
    ]
    expect(groupNavItems(items).map((g) => [g.label, g.items.map((i) => i.href)])).toEqual([
      ["G1", ["/a", "/c"]],
      ["G2", ["/b"]],
    ])
  })

  it("returns [] for no items", () => {
    expect(groupNavItems([])).toEqual([])
  })
})

describe("NAV_CONFIG groups", () => {
  it("orders the admin groups: Dia a dia, Análise, Configuração", () => {
    expect(groupNavItems(NAV_CONFIG.admin.items).map((g) => g.label)).toEqual([
      "Dia a dia",
      "Análise",
      "Configuração",
    ])
  })

  it("places the admin items in the agreed groups", () => {
    const groups = groupNavItems(NAV_CONFIG.admin.items)
    expect(groups[0].items.map((i) => i.label)).toEqual(["Dashboard", "Agenda", "Clientes"])
    expect(groups[1].items.map((i) => i.label)).toEqual(["Relatórios"])
    expect(groups[2].items.map((i) => i.label)).toEqual([
      "Serviços & Prestadores",
      "Developers",
      "API Docs",
      "Importar WhatsApp",
    ])
  })

  it("gives provider, owner and superadmin a single group", () => {
    for (const role of ["provider", "owner", "superadmin"] as Role[]) {
      expect(groupNavItems(NAV_CONFIG[role].items)).toHaveLength(1)
    }
  })

  it("has unique hrefs per role", () => {
    for (const role of Object.keys(NAV_CONFIG) as Role[]) {
      const hrefs = NAV_CONFIG[role].items.map((i) => i.href)
      expect(new Set(hrefs).size).toBe(hrefs.length)
    }
  })

  it("points every menu item to a page that exists", () => {
    for (const role of Object.keys(NAV_CONFIG) as Role[]) {
      for (const item of NAV_CONFIG[role].items) {
        const page = path.join(process.cwd(), "src", "app", item.href, "page.tsx")
        expect(existsSync(page), `${role}: ${item.href}`).toBe(true)
      }
    }
  })
})
