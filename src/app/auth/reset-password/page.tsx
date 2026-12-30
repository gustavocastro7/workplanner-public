"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { CenteredCard, Button, EmptyState } from "@/components/ui/DataDisplay";



function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword !== confirmPassword) {
      setError("As senhas não coincidem");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to reset password");
      setSuccess(true);
      setTimeout(() => router.push("/auth/signin"), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao redefinir senha");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <CenteredCard title="Link inválido" subtitle="Solicite um novo link de redefinição de senha." maxWidth="400px">
        <Button variant="primary" className="w-full">
          <Link href="/auth/forgot-password">Solicitar novo link</Link>
        </Button>
      </CenteredCard>
    );
  }

  if (success) {
    return (
      <CenteredCard title="Senha redefinida" subtitle="Redirecionando para o login..." maxWidth="400px" />
    );
  }

  return (
    <CenteredCard title="Redefinir senha" subtitle="Escolha uma nova senha para sua conta." maxWidth="400px">
      <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <label htmlFor="newPassword" style={{ fontWeight: 500, fontSize: "var(--fs-body)" }}>Nova senha</label>
          <input
            id="newPassword"
            type="password"
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            className="input"
            style={{ height: "38px" }}
          />
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <label htmlFor="confirmPassword" style={{ fontWeight: 500, fontSize: "var(--fs-body)" }}>Confirmar nova senha</label>
          <input
            id="confirmPassword"
            type="password"
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            className="input"
            style={{ height: "38px" }}
          />
        </div>
        {error && <p style={{ color: "var(--negative)", fontSize: "var(--fs-small)" }}>{error}</p>}
        <Button type="submit" variant="primary" className="w-full" disabled={loading}>
          {loading ? "Salvando..." : "Redefinir senha"}
        </Button>
      </form>
    </CenteredCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}