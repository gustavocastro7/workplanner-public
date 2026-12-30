export const dynamic = "force-dynamic";

export const metadata = {
  title: "Painel Super Admin",
  subtitle: "Painel de controle administrativo",
  breadcrumbs: [{ label: "Início", href: "/" }, { label: "Super Admin" }],
}

const defaultTitle = "Painel Super Admin"
const defaultSubtitle = "Painel de controle administrativo"
const defaultBreadcrumbs = [{ label: "Início", href: "/" }, { label: "Super Admin" }]

export default function SuperAdminPage() {
  return (
    <div>
      <h2>Painel Super Admin</h2>
      <p>Conteúdo do painel administrativo</p>
    </div>
  )
}