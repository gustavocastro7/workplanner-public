import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ROLE_HOME: Record<string, string> = {
  superadmin: "/superadmin",
  admin: "/admin/dashboard",
  owner: "/owner",
  provider: "/provider",
};

export default async function Home() {
  const session = await auth();

  if (session?.user) {
    const roles = session.user.roles ?? [];
    const isSuperAdmin = roles.some((r) => r.role === "superadmin");
    const activeRole = roles.find((r) => r.tenantId === session.user.activeTenant)?.role;
    const role = isSuperAdmin ? "superadmin" : (activeRole ?? roles[0]?.role);

    redirect(role && ROLE_HOME[role] ? ROLE_HOME[role] : "/auth/signin");
  }

  return (
    <main style={{
      minHeight: "100svh",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "48px",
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
          WorkPlanner
        </h1>
        <p style={{
          fontSize: "clamp(16px, 2vw, 20px)",
          lineHeight: 1.6,
          color: "var(--muted)",
          maxWidth: "480px",
          margin: "0 auto",
        }}>
          Organize agendas, clientes e equipes em um só lugar.
          <br />
          <span style={{ color: "var(--faint)", fontSize: "0.9em" }}>
            Multi-tenant SaaS para gestão de serviços de campo
          </span>
        </p>
      </div>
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
        Entrar
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M9 18l6-6-6-6" />
        </svg>
      </Link>
      <p style={{
        fontSize: "13px",
        color: "var(--faint)",
        maxWidth: "480px",
      }}>
        Ao continuar, você concorda com nossos
        <a href="/termos" style={{ color: "var(--accent)", textDecoration: "underline" }}>Termos de Serviço</a>
        e
        <a href="/privacidade" style={{ color: "var(--accent)", textDecoration: "underline" }}>Política de Privacidade</a>.
      </p>
    </main>
  );
}