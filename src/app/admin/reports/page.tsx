"use client" // Constitution II pervasive-dashboard exception: report type selection and export triggers span this whole page

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"


import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Download } from "lucide-react"

const REPORT_TYPES = [
  { value: "agenda", label: "Agenda" },
  { value: "providers", label: "Provedores" },
  { value: "clients", label: "Clientes" },
  { value: "services", label: "Serviços" },
  { value: "financial", label: "Financeiro" },
  { value: "profit", label: "Lucro" },
  { value: "receivables", label: "Contas a receber" },
  { value: "payables", label: "Contas a pagar" },
  { value: "cancellations", label: "Cancelamentos (financeiro)" },
]

export default function ReportsPage() {
  const [type, setType] = useState("agenda")
  const [rows, setRows] = useState<Record<string, unknown>[]>([])
  const [cancellationReport, setCancellationReport] = useState<Record<string, unknown[]> | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/admin/reports?type=${type}&format=json`)
      .then((res) => res.json())
      .then((data) => {
        if (type === "cancellations") {
          setCancellationReport(data)
          setRows([])
        } else {
          setRows(data.rows || [])
          setCancellationReport(null)
        }
      })
      .finally(() => setLoading(false))
  }, [type])

  function download(format: "csv" | "xlsx" | "pdf") {
    window.location.href = `/api/admin/reports?type=${type}&format=${format}`
  }

  const columns = rows.length > 0 ? Object.keys(rows[0]) : []

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Relatórios</h1>

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2 w-full lg:w-auto">
          <div className="lg:hidden">
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {REPORT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="lg:ml-auto">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="lg:hidden w-full lg:w-auto">
                <Download className="h-4 w-4 mr-1" />
                Baixar
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem onClick={() => download("pdf")}>PDF</DropdownMenuItem>
              <DropdownMenuItem onClick={() => download("xlsx")}>Excel</DropdownMenuItem>
              <DropdownMenuItem onClick={() => download("csv")}>CSV</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className="hidden lg:flex lg:items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => download("csv")}>
              <Download className="h-4 w-4 mr-1" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => download("xlsx")}>
              <Download className="h-4 w-4 mr-1" />
              Excel
            </Button>
            <Button variant="outline" size="sm" onClick={() => download("pdf")}>
              <Download className="h-4 w-4 mr-1" />
              PDF
            </Button>
          </div>
        </div>
      </div>

      <div className="lg:flex lg:gap-4">
        <aside className="lg:w-56 lg:flex-none hidden lg:block">
          <nav aria-label="Tipo de relatório" className="flex flex-col gap-1">
            {REPORT_TYPES.map((t) => (
              <button
                key={t.value}
                onClick={() => setType(t.value)}
                className={`
                  flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-left transition-colors
                  ${type === t.value
                    ? "bg-accent font-medium text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/50"
                  }
                `}
              >
                <span>{t.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        <div className="flex-1 min-w-0">
          {loading ? (
            <p className="text-sm text-muted-foreground">Carregando...</p>
          ) : cancellationReport ? (
            <div className="space-y-4">
              {(
                [
                  ["providerSection", "Visão do provedor"],
                  ["ownerSection", "Visão interna (empresa)"],
                  ["adminClientSection", "Visão do cliente"],
                ] as const
              ).map(([key, label]) => {
                const sectionRows = (cancellationReport[key] as Record<string, unknown>[]) || []
                const sectionColumns = sectionRows.length > 0 ? Object.keys(sectionRows[0]) : []
                return (
                  <Card key={key}>
                    <CardHeader>
                      <CardTitle>{label}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      {sectionRows.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Sem lançamentos.</p>
                      ) : (
                        <Table>
                          <TableHeader>
                            <TableRow>
                              {sectionColumns.map((c) => (
                                <TableHead key={c}>{c}</TableHead>
                              ))}
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {sectionRows.map((row, i) => (
                              <TableRow key={i}>
                                {sectionColumns.map((c) => (
                                  <TableCell key={c}>{String(row[c])}</TableCell>
                                ))}
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>{rows.length} registro(s)</CardTitle>
              </CardHeader>
              <CardContent>
                {rows.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sem dados.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {columns.map((c) => (
                          <TableHead key={c}>{c}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((row, i) => (
                        <TableRow key={i}>
                          {columns.map((c) => (
                            <TableCell key={c}>{String(row[c])}</TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}