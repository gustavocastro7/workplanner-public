"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";


import Link from "next/link";
import { signIn } from "next-auth/react";
import { CenteredCard, Button, EmptyState } from "@/components/ui/DataDisplay";

function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "/admin/clients";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const result = await signIn("credentials", { email, password, redirect: false });

    if (result?.error) {
      setError("Email ou senha inválidos");
      setLoading(false);
      return;
    }

    router.push(callbackUrl);
  }

  return (
    <CenteredCard
      title="Entrar no WorkPlanner"
      subtitle="Use suas credenciais para acessar sua conta."
      maxWidth="400px"
    >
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
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <label htmlFor="password" style={{ fontWeight: 500, fontSize: "var(--fs-body)" }}>Senha</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="input"
            style={{ height: "38px" }}
          />
        </div>
        {error && <p style={{ color: "var(--negative)", fontSize: "var(--fs-small)" }}>{error}</p>}
        <Button type="submit" variant="primary" className="w-full" disabled={loading}>
          {loading ? "Entrando..." : "Entrar"}
        </Button>
        <Link
          href="/auth/forgot-password"
          style={{
            textAlign: "center",
            fontSize: "var(--fs-small)",
            color: "var(--muted)",
            textDecoration: "none",
          }}
        >
          Esqueci minha senha
        </Link>
      </form>
    </CenteredCard>
  );
}

export default function SignInPage() {
  return <Suspense><SignInForm /></Suspense>;
}