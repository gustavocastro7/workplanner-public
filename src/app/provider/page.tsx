export const dynamic = "force-dynamic";

export const metadata = {
  title: "Minha Agenda",
  subtitle: "Minhas consultas e compromissos",
  breadcrumbs: [{ label: "Início", href: "/" }, { label: "Minha Agenda" }],
}

const defaultTitle = "Minha Agenda"
const defaultSubtitle = "Minhas consultas e compromissos"
const defaultBreadcrumbs = [{ label: "Início", href: "/" }, { label: "Minha Agenda" }]

export default function ProviderAgendaPage() {
  return (
    <div>
      <h2>Minha Agenda</h2>
      <p>Conteúdo da agenda do provedor</p>
    </div>
  )
}