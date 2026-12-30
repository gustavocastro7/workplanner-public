// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"

import { AdminDashboardClient } from "@/app/admin/dashboard/AdminDashboardClient"

function jsonResponse(body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    })
  )
}

const DASHBOARD = {
  counts: { scheduled: 1, executed: 2, pending: 1, upcoming: 1 },
  revenue: 1000,
  costs: 200,
  profit: 800,
  monthlyRevenue: [
    { year: 2026, month: 9, revenue: 400 },
    { year: 2026, month: 10, revenue: 1000 },
  ],
  servicesPerMonth: [{ year: 2026, month: 10, count: 3 }],
  mostActiveProviders: [],
  mostProfitableClients: [],
}

describe("AdminDashboardClient", () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal("fetch", fetchMock)

    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input)
      if (url === "/api/admin/dashboard") return jsonResponse(DASHBOARD)
      if (url.startsWith("/api/admin/financial/receivables")) {
        return jsonResponse({ receivables: [], pagination: { page: 1, limit: 25, total: 0, totalPages: 1 } })
      }
      if (url.startsWith("/api/admin/financial/payables")) {
        return jsonResponse({ payables: [], pagination: { page: 1, limit: 25, total: 0, totalPages: 1 } })
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })
  })

  it("loads the KPI data from /api/admin/dashboard instead of showing an error", async () => {
    render(<AdminDashboardClient />)

    expect(await screen.findByText("Receita")).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/dashboard")
    expect(screen.queryByText("Erro ao carregar dados")).not.toBeInTheDocument()
  })

  it("still renders the dashboard when there are no open receivables or payables", async () => {
    render(<AdminDashboardClient />)

    expect(await screen.findByText("Indicadores")).toBeInTheDocument()
    expect(screen.getByText("Nenhuma conta a receber")).toBeInTheDocument()
  })
})
