"use client";

import { useEffect, useState } from "react";
import {
  Plus,
  TrendingUp,
  TrendingDown,
  Clock,
  Users,
  DollarSign,
  AlertCircle,
  CheckCircle,
  XCircle,
  ArrowUpRight,
  ArrowDownRight,
  ExternalLink,
  Filter,
  Download,
  RefreshCw,
} from "lucide-react";
import {
  KPI,
  KPIStrip,
  Panel,
  Table,
  Pill,
  Button,
  Section,
  ChartCard,
  EmptyState,
  LoadingState,
  Tabs,
  TabPanel,
} from "@/components/ui/DataDisplay";
import {
  LineChart,
  BarChart,
  BarListChart,
  ChartsFmt,
} from "@/components/charts/Charts";
import { useToast } from "@/components/ui/use-toast";

const STATUS_LABEL: Record<string, { label: string; variant: "pos" | "neg" | "warn" | "neutral" }> = {
  open: { label: "Em aberto", variant: "warn" },
  overdue: { label: "Vencido", variant: "neg" },
  paid: { label: "Pago", variant: "pos" },
  scheduled: { label: "Agendado", variant: "neutral" },
  confirmed: { label: "Confirmado", variant: "pos" },
  in_execution: { label: "Em execução", variant: "warn" },
  executed: { label: "Executado", variant: "pos" },
  canceled: { label: "Cancelado", variant: "neg" },
  rescheduled: { label: "Reagendado", variant: "neutral" },
};

const MONTH_LABEL = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

interface DashboardData {
  counts: Record<string, number>;
  revenue: number;
  costs: number;
  profit: number;
  monthlyRevenue: { year: number; month: number; revenue: number }[];
  servicesPerMonth: { year: number; month: number; count: number }[];
  mostActiveProviders: { providerId: string; name: string; count: number }[];
  mostProfitableClients: { clientId: string; name: string; profit: number }[];
}

interface LedgerLine {
  _id: string;
  accountId: string;
  amount: number;
  amountPaid: number;
  remaining: number;
  description: string;
  status: string;
  dueDate?: string;
  clientName?: string;
  providerName?: string;
  appointmentId?: string;
  appointmentStatus?: string;
  appointmentDate?: string;
  serviceNames?: string[];
  clientNameSrc?: string;
  providerNameSrc?: string;
  paymentStatus?: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function AdminDashboardClient() {
  const { toast } = useToast();
  const [data, setData] = useState<DashboardData | null>(null);
  const [receivables, setReceivables] = useState<LedgerLine[]>([]);
  const [payables, setPayables] = useState<LedgerLine[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"receivables" | "payables">("receivables");
  const [receivablesPagination, setReceivablesPagination] = useState<Pagination>({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [payablesPagination, setPayablesPagination] = useState<Pagination>({ page: 1, limit: 25, total: 0, totalPages: 1 });

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [dashboardRes, receivablesRes, payablesRes] = await Promise.all([
        fetch("/api/admin/dashboard"),
        fetch(`/api/admin/financial/receivables?page=1&limit=25`),
        fetch(`/api/admin/financial/payables?page=1&limit=25`),
      ]);

      if (!dashboardRes.ok) {
        throw new Error("Não foi possível carregar os indicadores do dashboard");
      }
      setData(await dashboardRes.json());

      if (receivablesRes.ok) {
        const r = await receivablesRes.json();
        setReceivables(r.receivables);
        setReceivablesPagination({ ...r.pagination, page: 1 });
      }
      if (payablesRes.ok) {
        const p = await payablesRes.json();
        setPayables(p.payables);
        setPayablesPagination({ ...p.pagination, page: 1 });
      }
    } catch (error) {
      console.error("Failed to load dashboard", error);
      setError(error instanceof Error ? error.message : "Erro ao carregar dados");
    } finally {
      setLoading(false);
    }
  }

  async function loadReceivablesPage(page: number) {
    const res = await fetch(`/api/admin/financial/receivables?page=${page}&limit=${receivablesPagination.limit}`);
    if (!res.ok) return;
    const body = await res.json();
    setReceivables(body.receivables);
    setReceivablesPagination(body.pagination);
  }

  async function loadPayablesPage(page: number) {
    const res = await fetch(`/api/admin/financial/payables?page=${page}&limit=${payablesPagination.limit}`);
    if (!res.ok) return;
    const body = await res.json();
    setPayables(body.payables);
    setPayablesPagination(body.pagination);
  }

  useEffect(() => {
    load();
  }, []);

  async function settle(line: LedgerLine, amount: number, type: "client" | "provider") {
    try {
      const res = await fetch(
        `/api/admin/financial/accounts/${line.accountId}/transactions/${line._id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        toast({
          variant: "destructive",
          title: "Erro ao registrar pagamento",
          description: body.error || "Tente novamente",
        });
        return;
      }
      toast({
        variant: "default",
        title: type === "client" ? "Recebimento registrado" : "Pagamento registrado",
        description: "Lançamento marcado como pago",
      });
      load();
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Erro ao registrar pagamento",
        description: error instanceof Error ? error.message : "Tente novamente",
      });
    }
  }

  if (loading) {
    return (
      <div>
        <LoadingState rows={8} columns={4} />
      </div>
    );
  }

  if (!data) {
    return (
      <div>
        <EmptyState
          message={error ?? "Erro ao carregar dados"}
          action={<Button onClick={load}>Tentar novamente</Button>}
        />
      </div>
    );
  }

  const monthly = data.monthlyRevenue.map((m) => ({
    ...m,
    label: `${MONTH_LABEL[m.month - 1]}/${m.year}`,
  }));
  const perMonth = data.servicesPerMonth.map((m) => ({
    ...m,
    label: `${MONTH_LABEL[m.month - 1]}/${m.year}`,
  }));

  const pendingCount = data.counts.pending ?? 0;
  const upcomingCount = data.counts.upcoming ?? 0;

  const revenueTrend = data.monthlyRevenue.length >= 2
    ? data.monthlyRevenue[data.monthlyRevenue.length - 1].revenue - data.monthlyRevenue[data.monthlyRevenue.length - 2].revenue
    : 0;
  // A tenant with no revenue yet would otherwise show "Infinity%" as margin.
  // The KPI component prepends the sign based on `trend`, so these values are
  // absolute to avoid "++R$ ..." / "−−R$ ...".
  const profitMargin = data.revenue > 0 ? Math.abs((data.profit / data.revenue) * 100).toFixed(1) : "0.0";

  const receivablesHeaders = [
    "Cliente",
    "Serviço",
    "Valor",
    "Restante",
    "Vencimento",
    "Status",
    "Ação",
  ];

  const payablesHeaders = [
    "Prestador",
    "Serviço",
    "Valor",
    "Restante",
    "Vencimento",
    "Status",
    "Ação",
  ];

  const renderReceivablesRow = (line: LedgerLine) => {
    return [
      line.clientName || "—",
      // Service names from appointment
      (line.serviceNames || []).join(", ") || "—",
      formatCurrency(line.amount),
      formatCurrency(line.remaining ?? 0),
      line.dueDate ? new Date(line.dueDate).toLocaleDateString("pt-BR") : "—",
      // Status pill
      <Pill variant={STATUS_LABEL[line.status]?.variant || "neutral"}>
        {STATUS_LABEL[line.status]?.label || line.status}
      </Pill>,
      // Action: view appointment link
      <Button
        size="sm"
        variant="ghost"
        style={{ padding: "2px 6px", height: "20px", fontSize: "0.7rem" }}
        onClick={() => { window.location.href = "/admin/agenda"; }}
      >
        Ver
      </Button>,
    ];
  };

  const renderPayablesRow = (line: LedgerLine) => {
    return [
      line.providerName || "—",
      // Service names from appointment
      (line.serviceNames || []).join(", ") || "—",
      formatCurrency(line.amount),
      formatCurrency(line.remaining ?? 0),
      line.dueDate ? new Date(line.dueDate).toLocaleDateString("pt-BR") : "—",
      // Status pill
      <Pill variant={STATUS_LABEL[line.status]?.variant || "neutral"}>
        {STATUS_LABEL[line.status]?.label || line.status}
      </Pill>,
      // Action: view appointment link
      <Button
        size="sm"
        variant="ghost"
        style={{ padding: "2px 6px", height: "20px", fontSize: "0.7rem" }}
        onClick={() => { window.location.href = "/admin/agenda"; }}
      >
        Ver
      </Button>,
    ];
  };

  // Pagination helpers - separate page numbers for each table
  const receivablesPageNumbers = Array.from(
    { length: Math.min(receivablesPagination.totalPages, 5) },
    (_, i) => i + 1
  );

  const payablesPageNumbers = Array.from(
    { length: Math.min(payablesPagination.totalPages, 5) },
    (_, i) => i + 1
  );

  return (
    <div>
      {/* KPI Strip */}
      <Section title="Indicadores" action={<Button variant="ghost" size="sm" icon={<Download className="w-4 h-4" />}>Exportar</Button>}>
        <KPIStrip>
          <KPI
            label="Receita"
            value={ChartsFmt.money("BRL", 2)(data.revenue)}
            delta={{
              value: ChartsFmt.money("BRL", 2)(Math.abs(revenueTrend)),
              trend: revenueTrend === 0 ? "neutral" : revenueTrend > 0 ? "up" : "down",
              baseline: "mês anterior",
            }}
          />
          <KPI
            label="Custos"
            value={ChartsFmt.money("BRL", 2)(data.costs)}
          />
          <KPI
            label="Lucro"
            value={ChartsFmt.money("BRL", 2)(data.profit)}
            delta={{
              value: `${profitMargin}%`,
              trend: data.profit === 0 ? "neutral" : data.profit > 0 ? "up" : "down",
              baseline: "margem",
            }}
          />
          <KPI
            label="Pendentes"
            value={pendingCount}
            delta={{
              value: `${upcomingCount} agendados`,
              trend: "neutral",
              baseline: "esta semana",
            }}
          />
        </KPIStrip>
      </Section>

      {/* Status badges */}
      <Section title="Status dos agendamentos">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {Object.entries(data.counts)
            .filter(([key]) => key !== "pending" && key !== "upcoming")
            .map(([key, value]) => {
              const status = STATUS_LABEL[key] || { label: key, variant: "neutral" };
              return (
                <Pill key={key} variant={status.variant}>
                  {status.label}: {value}
                </Pill>
              );
            })}
          <Pill variant="neutral">Próximos: {upcomingCount}</Pill>
        </div>
      </Section>

      {/* Financial tables as primary view */}
      <Section title="Financeiro">
        <nav className="tabs" role="tablist" aria-label="Contas a receber e pagar">
          <button
            role="tab"
            aria-selected={activeTab === "receivables"}
            aria-controls="panel-receivables"
            id="tab-receivables"
            onClick={() => setActiveTab("receivables")}
            className={activeTab === "receivables" ? "active" : ""}
          >
            Contas a receber
          </button>
          <button
            role="tab"
            aria-selected={activeTab === "payables"}
            aria-controls="panel-payables"
            id="tab-payables"
            onClick={() => setActiveTab("payables")}
            className={activeTab === "payables" ? "active" : ""}
          >
            Contas a pagar
          </button>
        </nav>

        <div role="tabpanel" id="panel-receivables" aria-labelledby="tab-receivables" hidden={activeTab !== "receivables"}>
          {receivables.length === 0 ? (
            <EmptyState message="Nenhuma conta a receber" />
          ) : (
            <Table
              headers={receivablesHeaders}
              rows={receivables.map((line) => renderReceivablesRow(line))}
              alignRight={[3]}
            />
          )}
          {/* Pagination for receivables */}
          {receivablesPagination.totalPages > 1 && (
            <div style={{ marginTop: "16px", display: "flex", justifyContent: "center", gap: "4px" }}>
              {receivablesPageNumbers.map((page) => (
                <Button
                  key={page}
                  variant={receivablesPagination.page === page ? "primary" : "ghost"}
                  size="sm"
                  onClick={() => loadReceivablesPage(page)}
                >
                  {page}
                </Button>
              ))}
            </div>
          )}
        </div>

        <div role="tabpanel" id="panel-payables" aria-labelledby="tab-payables" hidden={activeTab !== "payables"}>
          {payables.length === 0 ? (
            <EmptyState message="Nenhuma conta a pagar" />
          ) : (
            <Table
              headers={payablesHeaders}
              rows={payables.map((line) => renderPayablesRow(line))}
              alignRight={[3]}
            />
          )}
          {/* Pagination for payables */}
          {payablesPagination.totalPages > 1 && (
            <div style={{ marginTop: "16px", display: "flex", justifyContent: "center", gap: "4px" }}>
              {payablesPageNumbers.map((page) => (
                <Button
                  key={page}
                  variant={payablesPagination.page === page ? "primary" : "ghost"}
                  size="sm"
                  onClick={() => loadPayablesPage(page)}
                >
                  {page}
                </Button>
              ))}
            </div>
          )}
        </div>
      </Section>

      {/* Charts row */}
      <div className="layout-grid top" style={{ marginBottom: "var(--gap)" }}>
        <ChartCard
          title="Receita mensal"
          subtitle="Últimos 12 meses"
          className="col-span-6"
        >
          <LineChart
            data={{
              labels: monthly.map((m) => m.label),
              series: [
                {
                  name: "Receita",
                  values: monthly.map((m) => m.revenue),
                  colour: "var(--chart-1)",
                },
              ],
            }}
            options={{
              height: 280,
              format: ChartsFmt.money("BRL", 0),
              fill: true,
              today: monthly.length - 1,
              todayLabel: "Mês atual",
            }}
          />
        </ChartCard>

        <ChartCard
          title="Serviços por mês"
          subtitle="Volume de atendimentos"
          className="col-span-6"
        >
          <BarChart
            data={{
              labels: perMonth.map((m) => m.label),
              values: perMonth.map((m) => m.count),
            }}
            options={{
              height: 280,
              highlight: perMonth.length - 1,
              colour: "var(--chart-1)",
            }}
          />
        </ChartCard>
      </div>

      {/* Provider ranking and Client profitability */}
      <div className="layout-grid top" style={{ marginBottom: "var(--gap)" }}>
        <Panel title="Provedores mais ativos" subtitle="Atendimentos no período" className="col-span-6">
          {data.mostActiveProviders.length === 0 ? (
            <EmptyState message="Sem dados de provedores no período" />
          ) : (
            <BarListChart
              rows={data.mostActiveProviders.map((p) => ({
                label: p.name,
                value: p.count,
              }))}
              options={{
                format: ChartsFmt.int,
                colour: "var(--chart-1)",
              }}
            />
          )}
        </Panel>

        <Panel title="Clientes mais lucrativos" subtitle="Lucro acumulado" className="col-span-6">
          {data.mostProfitableClients.length === 0 ? (
            <EmptyState message="Sem dados de clientes no período" />
          ) : (
            <BarListChart
              rows={data.mostProfitableClients.map((c) => ({
                label: c.name,
                value: c.profit,
              }))}
              options={{
                format: ChartsFmt.money("BRL", 0),
                colour: "var(--positive)",
              }}
            />
          )}
        </Panel>
      </div>
    </div>
  );
}