window.DOCS_DATA = window.DOCS_DATA || {}
window.DOCS_DATA.architecture = {
  layers: [
    { title: "Cliente", items: ["Browser (UI responsiva, tema claro/escuro, i18n)", "Integrações externas via API pública /api/v1 (API key)"] },
    { title: "Borda (src/proxy.ts)", items: ["Auth.js JWT (30 dias)", "Redirecionamento por role: /admin, /provider, /owner, /superadmin"] },
    { title: "UI (src/app)", items: ["Server Components por padrão; 'use client' só onde há interação", "Páginas: admin (agenda, clients, dashboard, reports, settings, developers, api-docs, import-whatsapp), provider, owner, superadmin, account, upload/[token]", "Componentes: src/components/ui (shadcn) é a fonte de estilo; formulários em diálogo usam FormDialog e Field", "globals.css só define tokens e o shell; classes próprias não podem ter nome de utility do Tailwind (guarda em tests/lib/css-collisions.test.ts). A grade própria é .layout-grid"] },
    { title: "API (src/app/api)", items: ["withTenantIsolation(): autentica e injeta tenant + user em todo handler", "withSuperAdmin(): operações entre tenants", "admin/services/[id]: GET e PUT de serviço (valida campos, filtra por tenantId, grava auditoria updated/Service)", "v1/*: API pública com API key e OpenAPI", "cron/*: agendas diárias e checagem de assinaturas", "webhooks/*: pagamentos (entrada) e outbound (saída)"] },
    { title: "Regras de negócio (src/lib)", items: ["service-fact/: execução, ledger, totais, sobreposição", "payments/: Stripe + provider simulado", "email, notifications, webhooks, audit, rate-limit", "memberships, user-directory, invitations"] },
    { title: "Dados (src/models)", items: ["Mongoose 9; todo documento tem tenantId", "Tenant, User, Client, Location, Provider, Service, Category, ServiceFact, FinancialAccount, Subscription, ApiKey, WebhookEndpoint/Delivery, AuditLog, EmailLog"] },
  ],
  containers: [
    { name: "app", port: 4200, note: "Next.js (http://localhost:4200)" },
    { name: "mongo", port: 4201, note: "MongoDB 7" },
    { name: "mailhog", port: 4202, note: "UI de e-mails (http://localhost:4202)" },
    { name: "mailhog (SMTP)", port: 4203, note: "Porta SMTP do Mailhog" },
  ],
  deploy: [
    "Produção: Vercel (plano Hobby) + MongoDB Atlas; push na main publica.",
    "Cron via vercel.json (agendas diárias, assinaturas).",
    "Local: docker compose up --build, ou npm run dev com MongoDB próprio.",
    "Versões: SemVer em package.json; npm run release cria o commit e a tag; /api/health expõe version e commit.",
    "Isolamento multi-tenant: banco compartilhado, tenantId em toda query.",
  ],
}
