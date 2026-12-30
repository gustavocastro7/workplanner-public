"use client";

import Link from "next/link";



export default function AuthErrorPage() {
  return (
    <main style={{
      minHeight: "100svh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "48px 24px",
      textAlign: "center",
      background: "var(--ground)",
      color: "var(--text)",
      fontFamily: "var(--font)",
    }}>
      <div style={{ maxWidth: "560px" }}>
        <div style={{
          width: "80px",
          height: "80px",
          borderRadius: "16px",
          background: "var(--accent)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          margin: "0 auto 24px",
        }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" style={{ width: 40, height: 40 }}>
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M9 12h6M12 9v6" />
          </svg>
        </div>
        <h1 style={{
          fontSize: "clamp(32px, 5vw, 48px)",
          fontWeight: 600,
          lineHeight: 1.15,
          letterSpacing: "-0.02em",
          marginBottom: "16px",
          color: "var(--text)",
        }}>
          Erro de Autenticação
        </h1>
        <p style={{
          fontSize: "clamp(16px, 2vw, 20px)",
          lineHeight: 1.6,
          color: "var(--muted)",
          maxWidth: "480px",
          margin: "0 auto",
        }}>
          Não foi possível concluir o login. Tente novamente.
        </p>
        <Link
          href="/auth/signin"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "10px",
            height: "48px",
            padding: "0 24px",
            borderRadius: "8px",
            background: "var(--primary)",
            color: "var(--primary-ink)",
            fontWeight: 500,
            fontSize: "16px",
            fontFamily: "inherit",
            textDecoration: "none",
            transition: "background-color 150ms ease",
          }}
        >
          Entrar
        </Link>
      </div>
    </main>
  );
}