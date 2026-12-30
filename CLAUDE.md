# WorkPlanner — Agent Context

## Project

**WorkPlanner**

WorkPlanner is a Multi-Tenant SaaS for managing service scheduling for companies that provide field services (cleaning, gardening, maintenance, pest control, security, etc.). It enables company admins to manage clients, locations, providers, appointments, financial tracking, and automated notifications — all in one platform with complete tenant isolation.

**Core Value:** A company admin can schedule a service appointment with a client, location, provider, and pricing — and the provider receives their agenda automatically. This operational loop must work flawlessly.

### Constraints

- **Tech stack**: Next.js 16, TypeScript strict, MongoDB/Mongoose, Auth.js, Vercel — requirements traced in `docs/superpowers/archive/specs/002-serviceflow-mvp/spec.md`
- **Multi-tenancy**: Complete data isolation is mandatory (FR-019) — every query must include `tenantId`
- **Performance**: <500ms p95 latency for core operations, <2s for 1,000 appointments (SC-007/SC-008)
- **Security**: Auth.js JWT, bcrypt password hashing, CRLF injection guards, audit logging
- **Scale**: Support 100+ concurrent companies, 1,000+ appointments per company

## Technology Stack

### Runtime & Language
- **Runtime**: Node.js ≥24.0.0 (per `engines` in `package.json`)
- **Language**: TypeScript 5.4+ with `strict: true` and `exactOptionalPropertyTypes: true`
- **Module**: ESM (`"module": "esnext"`, `"moduleResolution": "bundler"`)
- **Path aliases**: `@/*` → `./src/*`

### Framework
- **Next.js 16** (App Router) — `src/app/` directory
- **React 18** — SSR with `'use client'` only where needed
- **Node.js runtime** (not Edge) — required for Mongoose/bcrypt in `src/proxy.ts`

### Database
- **MongoDB Atlas** (production) / **MongoDB 7** (local via Docker)
- **Mongoose 9** ODM — schemas in `src/models/`
- Connection singleton: `src/lib/db.ts` (global cache pattern for serverless)

### Authentication
- **NextAuth (Auth.js) v5 beta** — `src/lib/auth.ts`
- **Credentials provider** (email/password only)
- **bcryptjs** for password hashing
- JWT strategy with 30-day max age
- Custom pages: `src/app/auth/signin/`, `src/app/auth/error/`

### UI
- **shadcn/ui** components (Radix primitives) — `src/components/ui/`
- **Tailwind CSS 4** with `@tailwindcss/postcss`
- **Lucide React** icons
- **React Hook Form** + **Zod 4** for validation

### Email
- **Nodemailer** — `src/lib/email.ts`
- SMTP configurable (Gmail, Zoho, Mailhog for dev)
- Tracked email with retry (3 attempts, immediate retries with no delay or backoff — `src/lib/email.ts`)
- EmailLog model for delivery status

### Payments
- **Stripe** (D-001) — `src/lib/payments/`
- Simulated provider for development (no real money moved)
- Webhook receiver: `src/app/api/webhooks/`

### Exports
- **PDF**: `pdfkit` — `src/lib/export.ts`
- **Excel**: `exceljs` — `src/lib/export.ts`
- **CSV**: Hand-rolled (no dependency)

### Testing
- **Vitest 4** — `vitest.config.ts`
- **React Testing Library** — component tests
- **Playwright** — E2E (available, not primary)
- **jsdom** — opt-in per file (`// @vitest-environment jsdom`)
- Node environment default (faster for API/lib tests)
- Coverage: v8 provider

### Build & Deploy
- **Vercel** (production target)
- **Docker** (local dev) — `Dockerfile` + `docker-compose.yml`
- Standalone output mode for Docker
- Vercel Cron for scheduled tasks (`vercel.json`)

### Dev Tooling
- **ESLint** + **Prettier**
- **PostCSS** + Tailwind
- Seed script: `npm run seed` (bootstraps demo tenant)

## Conventions

### Code Style
- **TypeScript strict mode** with `exactOptionalPropertyTypes: true`
- **ESLint** + **Prettier** for formatting
- **No comments** in production code unless explaining non-obvious business rules
- **Functional style** — exported functions preferred; the only classes are the payment providers implementing the `PaymentProvider` interface (`src/lib/payments/`)

### Naming Patterns
- **Files**: kebab-case (`password-reset.ts`, `user-linking.ts`)
- **Models**: PascalCase (`Client.ts`, `FinancialAccount.ts`)
- **Interfaces**: `I` prefix for Mongoose document interfaces (`ITenant`, `IUser`)
- **Types**: PascalCase without prefix for non-Mongoose types (`EmailOptions`, `AuthenticatedUser`)
- **Functions**: camelCase (`connectDB`, `sendTrackedEmail`, `recordAppointmentExecution`)
- **Constants**: UPPER_SNAKE_CASE (`DEFAULT_DUE_DAYS`, `MAX_ATTEMPTS`)

### Error Handling
- **API routes**: Return `NextResponse.json({ error: "message" }, { status: N })`
- **Middleware**: Return error response directly (401, 403, 404, 400)
- **Business logic**: Throw errors, let route handlers catch
- **Email**: Catch and log, don't throw (non-blocking)
- **Audit**: Never fail the main operation if audit logging fails

### Form Handling
- **React Hook Form** + **Zod** for validation
- **shadcn/ui** components for form elements
- Validation schemas defined inline or in `src/types/`
- Server-side validation mirrors client-side rules

### State Management
- **Server Components** for data fetching (default)
- **Client Components** (`'use client'`) only for interactivity
- **URL state** for filters (agenda view, reports)
- **Session** via NextAuth `useSession()` for auth state
- **No global state library** — React state + URL params sufficient

### Import Conventions
- **Path aliases**: `@/lib/auth`, `@/models/User`, `@/components/ui/button`
- **Barrel exports**: `src/models/index.ts` re-exports every model except `WebhookEvent` (import that one directly from `@/models/WebhookEvent`)
- **Relative imports**: Prefer the `@/` alias; modules pulled by plain-Node scripts (`src/lib/demo.ts`, via `scripts/seed.ts`) use relative paths with an explicit `.ts` extension

## Architecture

### Multi-Tenant Architecture
- **Isolation model**: Shared database, `tenantId` field on every document
- **Enforcement**: `withTenantIsolation()` middleware injects `tenant` and `user` into every handler
- **Super Admin**: `withSuperAdmin()` — operates across all tenants, no `tenantId` scoping
- **Workspace switching**: JWT token carries `activeTenant`; providers/owners can switch via `/api/user/switch-tenant`

### Entry Points
- **Web UI**: `src/app/layout.tsx` → `src/app/page.tsx` (root page, redirects to role-appropriate dashboard)
- **API**: `src/app/api/` — all endpoints
- **Cron**: `src/app/api/cron/` — triggered by Vercel Cron
- **Webhooks**: `src/app/api/webhooks/` — external service callbacks
- **Auth**: `src/app/auth/` — custom sign-in, error, forgot-password, reset-password pages

### Key Abstractions
- **`withTenantIsolation(handler)`** — wraps any API route with auth + tenant resolution
- **`withSuperAdmin(handler)`** — wraps super admin routes with cross-tenant auth
- **`connectDB()`** — singleton MongoDB connection (serverless-safe)
- **`logAction()`** — audit trail for critical actions
- **`sendTrackedEmail()`** — email with retry + delivery status tracking
- **`recordAppointmentExecution()`** — creates ledger entries on appointment execution
- **`markOverdueTransactions()`** — lazy overdue detection on read

### Role-Based Sections
| Route Prefix | Role | Description |
|---|---|---|
| `/admin` | admin | Company admin operations |
| `/provider` | provider | Provider agenda and execution |
| `/owner` | owner | Location owner view |
| `/superadmin` | superadmin | Platform-wide management |

## Documentação

- A documentação de arquitetura, features, fluxos e roteiros de treinamento vive em `docs/html/` (HTML estático, PT-BR). Ponto de entrada: `docs/html/index.html`; o README aponta para ele.
- Conteúdo em `docs/html/data/*.js` (architecture, features, runbooks, links). Atualizar junto com qualquer mudança de rota, modelo, fluxo ou container.
- Os ids de roteiros e passos (`runbooks.js`) são chaves do checklist salvo no navegador: não renomear ids existentes.
- O link da página do Notion do projeto fica em `docs/html/data/links.js` (`notion`).
- Executar: `npm run docs:serve` (servidor local em `127.0.0.1:4210`, status dos containers ao vivo). `docs/html/status.js` é gerado e não é versionado.

## Versionamento e deploy

- Todo deploy tem número de versão SemVer em `package.json` (patch = correção, minor = feature, major = quebra de contrato). Antes de qualquer push para `main` (que dispara o deploy na Vercel), rodar `npm run release -- <patch|minor|major>` e depois `git push origin main --follow-tags`.
- `npm run release` só roda em `main`, com `package.json`/`package-lock.json` limpos; ele commita `chore(release): vX.Y.Z` e cria a tag `vX.Y.Z`, sem fazer push.
- `/api/health` expõe `version` e `commit`. A aba Observabilidade do HTML de docs (`npm run docs:serve`) compara o git local com produção e mostra Atualizado, Defasado ou Desconhecido.

## Banco de dados

- Reset do banco (apagar e refazer a seed) só por `npm run db:reset -- --target=local|atlas`, que faz backup em `backups/` (ignorado pelo git), pede confirmação e exige `BETA_USER_PASSWORD` no ambiente para o Atlas.
- Nunca executar `--target=atlas` sem pedido explícito do usuário no chat. O HTML de docs só zera o banco local; para o Atlas mostra o comando.

## Superpowers Workflow

This project uses the **Superpowers** skill framework (OpenCode plugin at `C:\Users\comur\.config\opencode\node_modules\superpowers`).

- **Brainstorming** before creative work → `docs/superpowers/specs/YYYY-MM-DD-<topic>-design.md`
- **Planning** (writing-plans) → `docs/superpowers/plans/YYYY-MM-DD-<feature-name>.md`
- **Execution**: subagent-driven-development (recommended) or executing-plans, task-by-task with checkboxes in the plan file
- **Debugging**: systematic-debugging before fixing; verification-before-completion before claiming done
- **Testing**: test-driven-development for new behavior
- Historical planning artifacts live (read-only) in `docs/superpowers/archive/{planning,specs}`.

Never make direct edits to `src/` outside a written plan unless the user explicitly asks to bypass the workflow.
