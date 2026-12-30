"use client";

import { useEffect, useState } from "react";
import Link from "next/link";



export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset?: () => void;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <html lang="pt-BR">
        <body style={{ margin: 0, padding: "48px 24px", fontFamily: "system-ui, sans-serif", textAlign: "center", background: "#fff", color: "#111" }}>
          <div>Carregando...</div>
        </body>
      </html>
    );
  }

  const handleReset = () => {
    if (reset) {
      try {
        reset();
      } catch (e) {
        console.warn("Reset not available");
      }
    }
  };

  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, padding: "48px 24px", fontFamily: "system-ui, sans-serif", textAlign: "center", background: "#fff", color: "#111" }}>
        <h1 style={{ fontSize: "32px", fontWeight: 600, marginBottom: "16px" }}>
          Erro Inesperado
        </h1>
        <p style={{ fontSize: "16px", color: "#666", marginBottom: "24px" }}>
          Algo deu errado. Tente recarregar a p&aacute;gina.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: "12px", alignItems: "center" }}>
          <button
            onClick={handleReset}
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "10px",
              height: "48px",
              padding: "0 24px",
              borderRadius: "8px",
              background: "#1b6c80",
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
              gap: "10px",
              height: "48px",
              padding: "0 24px",
              borderRadius: "8px",
              background: "#1b6c80",
              color: "white",
              fontWeight: 500,
              fontSize: "16px",
              fontFamily: "inherit",
              textDecoration: "none",
            }}
          >
            Ir para In&iacute;cio
          </Link>
        </div>
      </body>
    </html>
  );
}