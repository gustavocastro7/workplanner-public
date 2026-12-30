"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/DataDisplay";



export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
    } finally {
      setSubmitted(true);
      setLoading(false);
    }
  }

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
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 40, height: 40 }}>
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
          Esqueci minha senha
        </h1>
        <p style={{
          fontSize: "clamp(16px, 2vw, 20px)",
          lineHeight: 1.6,
          color: "var(--muted)",
          maxWidth: "480px",
          margin: "0 auto",
        }}>
          Informe seu email para receber um link de redefinição de senha.
        </p>
        {submitted ? (
          <p style={{ color: "var(--muted)", fontSize: "var(--fs-body)" }}>
            Se existe uma conta com esse email, enviamos um link de redefinição de senha.
          </p>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <label htmlFor="email" style={{ fontWeight: 500, fontSize: "var(--fs-body)" }}>Email</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="input"
                style={{ height: "38px" }}
              />
            </div>
            <Button type="submit" variant="primary" className="w-full" disabled={loading}>
              {loading ? "Enviando..." : "Enviar link de redefinição"}
            </Button>
          </form>
        )}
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
            transition: "background-color 150ms ease, transform 120ms ease",
          }}
        >
          Voltar ao login
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </Link>
      </div>
    </main>
  );
}