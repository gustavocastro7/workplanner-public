"use client";

import React, { ReactNode } from "react";

interface KPIProps {
  label: string;
  value: string | number;
  delta?: { value: string; trend: "up" | "down" | "neutral"; baseline?: string };
  trend?: "up" | "down" | "neutral";
}

export function KPI({ label, value, delta, trend }: KPIProps) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value num">
        {value}
        {delta && (
          <small>{delta.baseline ? ` vs ${delta.baseline}` : ""}</small>
        )}
      </div>
      {delta && (
        <div className="delta">
          <span className={delta.trend === "up" ? "up" : delta.trend === "down" ? "down" : ""}>
            {delta.trend === "up" ? "+" : delta.trend === "down" ? "−" : ""}{delta.value}
          </span>
          {delta.baseline && <span> vs {delta.baseline}</span>}
        </div>
      )}
    </div>
  );
}

interface KPIStripProps {
  children: ReactNode;
  role?: "tablist";
  className?: string;
}

export function KPIStrip({ children, role, className = "" }: KPIStripProps) {
  return (
    <div className={`kpis ${className}`} role={role} aria-orientation="horizontal">
      {children}
    </div>
  );
}

interface KPITabProps extends KPIProps {
  selected?: boolean;
  onClick?: () => void;
}

export function KPITab({ label, value, delta, selected, onClick }: KPITabProps) {
  return (
    <div
      className="kpi"
      role="tab"
      aria-selected={selected}
      tabIndex={selected ? 0 : -1}
      onClick={onClick}
      onKeyDown={(e) => e.key === "Enter" && onClick?.()}
    >
      <div className="kpi-label">{label}</div>
      <div className="kpi-value num">{value}</div>
      {delta && (
        <div className="delta">
          <span className={delta.trend === "up" ? "up" : delta.trend === "down" ? "down" : ""}>
            {delta.trend === "up" ? "+" : delta.trend === "down" ? "−" : ""}{delta.value}
          </span>
        </div>
      )}
    </div>
  );
}

interface PanelProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  headerClassName?: string;
}

export function Panel({ children, title, subtitle, action, className = "", headerClassName = "" }: PanelProps) {
  return (
    <article className={`panel ${className}`}>
      {(title || action) && (
        <header className={`panel-header ${headerClassName}`}>
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p className="meta">{subtitle}</p>}
          </div>
          {action && <div>{action}</div>}
        </header>
      )}
      <div>{children}</div>
    </article>
  );
}

interface CardProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = "" }: CardProps) {
  return <div className={`panel ${className}`}>{children}</div>;
}

interface TableProps {
  headers: string[];
  rows: (string | number | ReactNode)[][];
  alignRight?: number[];
  onRowClick?: (index: number, row: (string | number | ReactNode)[]) => void;
  selectedIndex?: number;
  emptyMessage?: string;
  className?: string;
}

export function Table({
  headers,
  rows,
  alignRight = [],
  onRowClick,
  selectedIndex,
  emptyMessage = "Nenhum registro.",
  className = "",
}: TableProps) {
  if (rows.length === 0) {
    return <div className="empty">{emptyMessage}</div>;
  }

  return (
    <div className={`table-wrap ${className}`}>
      <table>
        <thead>
          <tr>
            {headers.map((header, i) => (
              <th key={i} className={alignRight.includes(i) ? "n" : ""}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr
              key={rowIndex}
              aria-selected={rowIndex === selectedIndex}
              onClick={() => onRowClick?.(rowIndex, row)}
              style={{ cursor: onRowClick ? "pointer" : "default" }}
            >
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className={alignRight.includes(cellIndex) ? "n" : ""}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface PillProps {
  children: ReactNode;
  variant?: "neutral" | "pos" | "neg" | "warn";
  className?: string;
}

export function Pill({ children, variant = "neutral", className = "" }: PillProps) {
  const variants = {
    neutral: "pill",
    pos: "pill pos",
    neg: "pill neg",
    warn: "pill warn",
  };
  return <span className={`${variants[variant]} ${className}`}>{children}</span>;
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  icon?: ReactNode;
  iconPosition?: "left" | "right";
}

export function Button({
  children,
  variant = "secondary",
  size = "md",
  loading = false,
  icon,
  iconPosition = "left",
  className = "",
  disabled,
  ...props
}: ButtonProps) {
  const baseClass = "btn";
  const variantClass = variant === "primary" ? "primary" : variant === "ghost" ? "ghost" : "";
  const sizeStyles = {
    sm: { height: "28px", padding: "0 8px", fontSize: "var(--fs-small)" },
    md: { height: "var(--control-height)", padding: "0 12px", fontSize: "var(--fs-body)" },
    lg: { height: "40px", padding: "0 16px", fontSize: "var(--fs-body)" },
  };

  return (
    <button
      className={`${baseClass} ${variantClass} ${className}`}
      style={{
        ...sizeStyles[size],
        opacity: loading || disabled ? 0.5 : 1,
        cursor: loading || disabled ? "not-allowed" : "pointer",
      }}
      disabled={loading || disabled}
      {...props}
    >
      {loading ? (
        <svg className="animate-spin w-4 h-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        </svg>
      ) : icon && iconPosition === "left" ? (
        <span className="icon" style={{ display: "flex", alignItems: "center" }}>{icon}</span>
      ) : null}
      <span>{children}</span>
      {icon && iconPosition === "right" && (
        <span className="icon" style={{ display: "flex", alignItems: "center" }}>{icon}</span>
      )}
    </button>
  );
}

interface TabsProps {
  tabs: readonly { value: string; label: string }[];
  activeTab: string;
  onChange: (value: string) => void;
  className?: string;
}

export function Tabs({ tabs, activeTab, onChange, className = "" }: TabsProps) {
  return (
    <nav className={`tabs ${className}`} role="tablist" aria-label="Abas">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          aria-selected={activeTab === tab.value}
          aria-controls={`panel-${tab.value}`}
          id={`tab-${tab.value}`}
          onClick={() => onChange(tab.value)}
          className={activeTab === tab.value ? "" : ""}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  );
}

interface TabPanelProps {
  value: string;
  activeTab: string;
  children: ReactNode;
  id?: string;
}

export function TabPanel({ value, activeTab, children, id }: TabPanelProps) {
  if (activeTab !== value) return null;
  return (
    <div role="tabpanel" id={id || `panel-${value}`} aria-labelledby={`tab-${value}`}>
      {children}
    </div>
  );
}

interface ChartCardProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function ChartCard({ title, subtitle, children, action, className = "" }: ChartCardProps) {
  return (
    <div className={`panel ${className}`}>
      <header className="chart-head">
        <div>
          <h3>{title}</h3>
          {subtitle && <p className="meta" style={{ fontSize: "var(--fs-small)" }}>{subtitle}</p>}
        </div>
        {action && <div>{action}</div>}
      </header>
      <div className="chart">{children}</div>
    </div>
  );
}

interface SectionProps {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  subtitle?: string;
  className?: string;
}

export function Section({ title, children, action, subtitle, className = "" }: SectionProps) {
  return (
    <section className={className} style={{ marginBottom: "var(--gap)" }}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px", gap: "12px" }}>
        <div>
          <h2 style={{ fontSize: "var(--fs-section)", fontWeight: 600 }}>{title}</h2>
          {subtitle && <p className="meta" style={{ marginTop: "4px" }}>{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

interface EmptyStateProps {
  message: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ message, action, className = "" }: EmptyStateProps) {
  return (
    <div className={`empty ${className}`}>
      <p>{message}</p>
      {action && <div style={{ marginTop: "16px" }}>{action}</div>}
    </div>
  );
}

interface LoadingStateProps {
  rows?: number;
  columns?: number;
  className?: string;
}

export function LoadingState({ rows = 5, columns = 4, className = "" }: LoadingStateProps) {
  return (
    <div className={className}>
      <div className="layout-grid" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="panel skeleton" style={{ height: "120px" }} />
        ))}
      </div>
    </div>
  );
}

interface BreadcrumbProps {
  items: { label: string; href?: string }[];
  className?: string;
}

export function Breadcrumb({ items, className = "" }: BreadcrumbProps) {
  return (
    <nav className={`breadcrumb ${className}`} aria-label="Navegação" style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "var(--fs-small)", color: "var(--muted)", marginBottom: "16px", flexWrap: "wrap" }}>
      {items.map((item, i) => (
        <span key={i} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {i > 0 && <span style={{ color: "var(--faint)" }}>/</span>}
          {item.href ? (
            <a href={item.href} style={{ color: "var(--muted)", transition: "color var(--t-hover) ease" }} onMouseEnter={(e) => e.currentTarget.style.color = "var(--text)"} onMouseLeave={(e) => e.currentTarget.style.color = "var(--muted)"}>
              {item.label}
            </a>
          ) : (
            <span style={{ color: "var(--text)", fontWeight: 500 }}>{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

interface CenteredCardProps {
  children?: ReactNode;
  title?: string;
  subtitle?: string;
  className?: string;
  maxWidth?: string;
}

export function CenteredCard({ children, title, subtitle, className = "", maxWidth = "400px" }: CenteredCardProps) {
  return (
    <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--pad)" }}>
      <article className={`panel ${className}`} style={{ width: "100%", maxWidth, padding: "var(--card-pad)" }}>
        {title && (
          <header style={{ marginBottom: "24px", textAlign: "center" }}>
            <h1 style={{ fontSize: "var(--fs-title)", fontWeight: 600, marginBottom: "8px" }}>{title}</h1>
            {subtitle && <p className="sub">{subtitle}</p>}
          </header>
        )}
        {children}
      </article>
    </main>
  );
}