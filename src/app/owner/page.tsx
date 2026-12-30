export const dynamic = "force-dynamic";

export const metadata = {
  title: "Minhas Localizações",
  subtitle: "Minhas localizações e endereços",
  breadcrumbs: [{ label: "Início", href: "/" }, { label: "Minhas Localizações" }],
}

const defaultTitle = "Minhas Localizações"
const defaultSubtitle = "Minhas localizações e endereços"
const defaultBreadcrumbs = [{ label: "Início", href: "/" }, { label: "Minhas Localizações" }]

export default function OwnerPage() {
  return (
    <div>
      <h2>Minhas Localizações</h2>
      <p>Conteúdo da página de localizações</p>
    </div>
  )
}