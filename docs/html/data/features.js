window.DOCS_DATA = window.DOCS_DATA || {}
window.DOCS_DATA.features = {
  roles: [
    { id: "admin", name: "Admin da empresa", route: "/admin", summary: "Opera a empresa: cadastros, agenda, financeiro e integrações.", items: ["CRUD de clientes, locais, serviços, categorias e providers", "Edição pela UI de clientes, serviços, locais e preço por cliente (diálogos de criação reaproveitados em modo edição)", "Agenda e recorrência de atendimentos; serviço que exige local aceita local cadastrado ou observação de local; botão \"+ Novo local\" no agendamento cria o local do cliente escolhido e o seleciona", "Edição de data, horário, provedor, local e notas do agendamento (provedor bloqueado após a execução; aviso de conflito de horário)", "Dashboard e relatórios (PDF, Excel, CSV)", "Financeiro: a receber, a pagar, ledger, pagamentos simulados", "API keys, webhooks, usuários, importação de WhatsApp, assinatura"] },
    { id: "provider", name: "Provider", route: "/provider", summary: "Executa os atendimentos em campo.", items: ["Recebe a agenda por e-mail (cron diário) e na UI", "Check-in por GPS", "Fotos (inclusive em lote por link com token)", "Assinatura do cliente", "Confirmação de execução, que gera lançamentos no ledger"] },
    { id: "owner", name: "Owner do local", route: "/owner", summary: "Acompanha os locais sob sua responsabilidade.", items: ["Lista de locais vinculados", "Atendimentos realizados em cada local"] },
    { id: "superadmin", name: "Superadmin", route: "/superadmin", summary: "Gerencia a plataforma.", items: ["Empresas (tenants) e usuários por empresa", "Pagamentos e assinaturas", "Métricas da plataforma"] },
  ],
  flow: [
    "Admin agenda: cliente + local + provider + preço",
    "Provider recebe a agenda (e-mail diário e /provider)",
    "Em campo: check-in GPS, fotos e assinatura",
    "Confirmação de execução gera o ledger",
    "Financeiro (a receber/pagar) e relatórios fecham o ciclo",
  ],
}
