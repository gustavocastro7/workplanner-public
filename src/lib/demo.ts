// Imports here are relative and carry the .ts extension, unlike the rest of
// src/. scripts/seed.ts pulls this module in under plain Node, whose ESM
// loader resolves neither the "@/" alias (a TypeScript/bundler concept) nor
// extensionless specifiers. Next and Vitest handle relative paths fine, so
// this costs nothing at runtime and keeps the seed working.
import mongoose from "mongoose"
import Tenant from "../models/Tenant.ts"
import Subscription from "../models/Subscription.ts"
import User from "../models/User.ts"
import Client from "../models/Client.ts"
import Location from "../models/Location.ts"
import Service from "../models/Service.ts"
import { Provider } from "../models/Provider.ts"
import ClientServicePrice from "../models/ClientServicePrice.ts"
import ProviderServiceRate from "../models/ProviderServiceRate.ts"
import ServiceFact from "../models/ServiceFact.ts"
import FinancialAccount from "../models/FinancialAccount.ts"
import AuditLog from "../models/AuditLog.ts"
import { addDays, dayStart, todayInTimezone } from "./timezone.ts"
import { computeFactTotals } from "./service-fact/totals.ts"

// A public sandbox: anyone may sign in, change anything, and find it back the
// way it started. Everything here is scoped to one tenant identified by
// DEMO_TENANT_SLUG, and every delete below filters on that tenant's id — this
// module must never be able to touch a real company's data.

export const DEMO_TENANT_SLUG = "demo"
export const DEMO_USER_EMAIL = "demo@workplanner.test"

// The product was called ServiceFlow before; deployments seeded back then hold
// the demo account under this address, and ensureDemoTenant renames it.
const LEGACY_DEMO_USER_EMAIL = "demo@serviceflow.test"

// Safe to keep in source, unlike a real account's: this login is meant to be
// published, and it can only ever reach the sandbox tenant.
export const DEMO_USER_PASSWORD = "demo1234"

const TIMEZONE = "America/Sao_Paulo"

export function isDemoEmail(email: string | null | undefined): boolean {
  return typeof email === "string" && email.toLowerCase() === DEMO_USER_EMAIL
}

// Collections that hold per-tenant data. Tenant, Subscription and User are
// handled separately because the demo tenant and its user survive a reset.
const TENANT_DATA_MODELS = [
  ServiceFact,
  ClientServicePrice,
  ProviderServiceRate,
  Location,
  Client,
  Service,
  Provider,
  FinancialAccount,
  AuditLog,
]

export async function findDemoTenant() {
  return Tenant.findOne({ slug: DEMO_TENANT_SLUG })
}

// Wipes the sandbox and rebuilds it. Returns null when no demo tenant exists,
// so callers on a deployment without a sandbox do nothing rather than fail.
export async function resetDemoTenant() {
  const tenant = await findDemoTenant()
  if (!tenant) return null

  const tenantId = tenant._id

  // Every filter is scoped by tenantId. An unscoped deleteMany here would empty
  // the platform.
  await Promise.all(TENANT_DATA_MODELS.map((model) => model.deleteMany({ tenantId })))

  // The Appointment model is gone, but deployments seeded before the
  // ServiceFact migration may still hold its documents for this tenant.
  await mongoose.connection.collection("appointments").deleteMany({ tenantId })

  await seedDemoData(tenantId)
  return tenant
}

// Creates the sandbox tenant, its user and its data. Idempotent: safe to run
// against an existing sandbox.
export async function ensureDemoTenant() {
  let tenant = await findDemoTenant()

  if (!tenant) {
    tenant = await Tenant.create({
      name: "Demo Serviços",
      slug: DEMO_TENANT_SLUG,
      contactEmail: DEMO_USER_EMAIL,
      subscriptionStatus: "trial",
      settings: { defaultTimezone: TIMEZONE, currency: "BRL" },
    })
  }

  const now = new Date()
  const periodEnd = addDays(now, 365)
  await Subscription.findOneAndUpdate(
    { tenantId: tenant._id },
    {
      plan: "starter",
      status: "trial",
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      trialEndsAt: periodEnd,
    },
    { upsert: true, new: true }
  )

  // The demo user is an admin *of the sandbox tenant only*. It is deliberately
  // never given the superadmin role, which would reach every company.
  const demoUser = await User.findOne({ email: { $in: [DEMO_USER_EMAIL, LEGACY_DEMO_USER_EMAIL] } }).select("+password")
  if (demoUser) {
    demoUser.email = DEMO_USER_EMAIL
    demoUser.password = DEMO_USER_PASSWORD
    demoUser.tenants = [{ tenantId: tenant._id, role: "admin" }]
    demoUser.activeTenant = tenant._id
    demoUser.isActive = true
    await demoUser.save()
  } else {
    await new User({
      name: "Usuário Demo",
      email: DEMO_USER_EMAIL,
      password: DEMO_USER_PASSWORD,
      isActive: true,
      tenants: [{ tenantId: tenant._id, role: "admin" }],
      activeTenant: tenant._id,
    }).save()
  }

  await resetDemoTenant()
  return tenant
}

async function seedDemoData(tenantId: unknown) {
  const today = dayStart(todayInTimezone(TIMEZONE))

  const client = await Client.create({
    tenantId,
    name: "Condomínio Jardins",
    businessName: "Condomínio Residencial Jardins",
    email: "contato@jardins.demo",
    phone: "(11) 98888-1111",
    status: "active",
  })

  const [locationA, locationB] = await Location.create([
    {
      tenantId,
      clientId: client._id,
      name: "Torre A",
      address: "Rua das Acácias, 100",
      city: "São Paulo",
      state: "SP",
      zip: "01234-000",
    },
    {
      tenantId,
      clientId: client._id,
      name: "Torre B",
      address: "Rua das Acácias, 200",
      city: "São Paulo",
      state: "SP",
      zip: "01234-000",
    },
  ])

  const [cleaning, garden] = await Service.create([
    { tenantId, name: "Limpeza de área comum", category: "Limpeza", estimatedDuration: 120, defaultPrice: 350 },
    { tenantId, name: "Jardinagem", category: "Manutenção", estimatedDuration: 180, defaultPrice: 500 },
  ])

  const [ana, bruno] = await Provider.create([
    { tenantId, name: "Ana Souza", email: "ana@provider.demo", phone: "(11) 97777-2222", isActive: true },
    { tenantId, name: "Bruno Lima", email: "bruno@provider.demo", phone: "(11) 96666-3333", isActive: true },
  ])

  await ClientServicePrice.create([
    { tenantId, clientId: client._id, serviceId: cleaning!._id, price: 320 },
    { tenantId, clientId: client._id, serviceId: garden!._id, price: 480 },
  ])

  await ProviderServiceRate.create([
    { tenantId, providerId: ana!._id, serviceId: cleaning!._id, rate: 180 },
    { tenantId, providerId: bruno!._id, serviceId: garden!._id, rate: 260 },
  ])

  type DemoRef = { _id: unknown; name: string }
  type DemoService = DemoRef & { category: string; estimatedDuration?: number }

  const buildFact = (input: {
    location: DemoRef
    service: DemoService
    provider: DemoRef
    date: Date
    startTime: string
    endTime: string
    unitPrice: number
    providerPayment: number
    status: "executed" | "confirmed" | "scheduled"
  }) => {
    const item = {
      serviceId: input.service._id,
      serviceSnapshot: {
        name: input.service.name,
        category: input.service.category,
        ...(input.service.estimatedDuration !== undefined ? { estimatedDuration: input.service.estimatedDuration } : {}),
      },
      quantity: 1,
      unitPrice: input.unitPrice,
      discount: 0,
      total: input.unitPrice,
      providerPayment: input.providerPayment,
    }
    const executed = input.status === "executed"

    return {
      tenantId,
      clientId: client._id,
      clientSnapshot: { _id: client._id, name: client.name },
      locationId: input.location._id,
      locationSnapshot: { _id: input.location._id, name: input.location.name },
      providerId: input.provider._id,
      providerSnapshot: { _id: input.provider._id, name: input.provider.name },
      date: input.date,
      startTime: input.startTime,
      endTime: input.endTime,
      items: [item],
      expenses: [],
      credits: [],
      ...computeFactTotals({ items: [item], expenses: [], credits: [] }),
      status: input.status,
      paymentStatus: executed ? ("open" as const) : ("not_executed" as const),
      ...(executed ? { executedAt: input.date } : {}),
    }
  }

  // A spread of dates and statuses so the agenda, dashboard and reports all
  // have something to show the moment someone signs in.
  await ServiceFact.create([
    buildFact({
      location: locationA!,
      service: cleaning!,
      provider: ana!,
      date: addDays(today, -7),
      startTime: "09:00",
      endTime: "11:00",
      unitPrice: 320,
      providerPayment: 180,
      status: "executed",
    }),
    buildFact({
      location: locationB!,
      service: garden!,
      provider: bruno!,
      date: addDays(today, -2),
      startTime: "14:00",
      endTime: "17:00",
      unitPrice: 480,
      providerPayment: 260,
      status: "executed",
    }),
    buildFact({
      location: locationA!,
      service: cleaning!,
      provider: ana!,
      date: today,
      startTime: "09:00",
      endTime: "11:00",
      unitPrice: 320,
      providerPayment: 180,
      status: "confirmed",
    }),
    buildFact({
      location: locationB!,
      service: garden!,
      provider: bruno!,
      date: addDays(today, 3),
      startTime: "08:00",
      endTime: "11:00",
      unitPrice: 480,
      providerPayment: 260,
      status: "scheduled",
    }),
  ])
}
