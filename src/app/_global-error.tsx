import Link from "next/link";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default function GlobalError({
  error: _error,
}: {
  error: Error & { digest?: string };
}) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, padding: "48px 24px", fontFamily: "system-ui, sans-serif", textAlign: "center", background: "#fff", color: "#111" }}>
        <h1 style={{ fontSize: "32px", fontWeight: 600, marginBottom: "16px" }}>
          Erro Inesperado
        </h1>
        <p style={{ fontSize: "16px", color: "#666", marginBottom: "24px" }}>
          Algo deu errado. Tente recarregar a p&aacute;gina.
        </p>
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
      </body>
    </html>
  );
}