import React from "react"

interface SimpleLayoutProps {
  children: React.ReactNode;
  className?: string;
}

export function SimpleLayout({ children, className = "" }: SimpleLayoutProps) {
  return (
    <div className={`simple-layout ${className}`} style={{ minHeight: "100svh", display: "flex", flexDirection: "column" }}>
      {children}
    </div>
  )
}

interface CenteredCardProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  className?: string;
  maxWidth?: string;
}

export function CenteredCard({ children, title, subtitle, className = "", maxWidth = "400px" }: CenteredCardProps) {
  return (
    <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "var(--pad)" }}>
      <article className="panel" style={{ width: "100%", maxWidth, padding: "var(--card-pad)" }}>
        {title && (
          <header style={{ marginBottom: "24px", textAlign: "center" }}>
            <h1 style={{ fontSize: "var(--fs-title)", fontWeight: 600, marginBottom: "8px" }}>{title}</h1>
            {subtitle && <p className="sub">{subtitle}</p>}
          </header>
        )}
        {children}
      </article>
    </main>
  )
}