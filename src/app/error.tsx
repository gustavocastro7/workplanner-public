"use client"

import Link from "next/link"

// This is a route-level error boundary: the root layout still provides
// <html>/<body>, so rendering them here nests two documents and breaks
// hydration. Only global-error.tsx owns those tags.
export default function RootError({
  error: _error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <main
      style={{
        minHeight: "60svh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "48px 24px",
        fontFamily: "system-ui, sans-serif",
        textAlign: "center",
      }}
    >
      <h1 style={{ fontSize: "32px", fontWeight: 600, marginBottom: "16px" }}>Erro Inesperado</h1>
      <p style={{ fontSize: "16px", color: "var(--muted)", marginBottom: "24px" }}>
        Algo deu errado. Tente recarregar a página.
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: "12px", alignItems: "center" }}>
        <button
          onClick={() => reset()}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            height: "48px",
            padding: "0 24px",
            borderRadius: "8px",
            background: "var(--accent)",
            color: "white",
            fontWeight: 500,
            fontSize: "16px",
            fontFamily: "inherit",
            border: "none",
            cursor: "pointer",
          }}
        >
          Tentar Novamente
        </button>
        <Link
          href="/"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            height: "48px",
            padding: "0 24px",
            borderRadius: "8px",
            border: "1px solid var(--border)",
            color: "var(--text)",
            fontWeight: 500,
            fontSize: "16px",
            textDecoration: "none",
          }}
        >
          Ir para Início
        </Link>
      </div>
    </main>
  )
}
