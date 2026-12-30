import { describe, it, expect, vi, beforeEach } from "vitest"

const DEMO_TENANT = { _id: "demo-tenant-id", name: "Demo Serviços", slug: "demo" }

const mockTenant = { findOne: vi.fn(), create: vi.fn() }
const mockSubscription = { findOneAndUpdate: vi.fn() }
const mockUser = { findOne: vi.fn() }

// Every per-tenant collection the reset is allowed to clear.
const deleteMany = vi.fn().mockResolvedValue({ deletedCount: 0 })
const collection = () => ({ deleteMany, create: vi.fn().mockResolvedValue([{ _id: "x" }, { _id: "y" }]) })

const mockServiceFact = collection()
const legacyDeleteMany = vi.fn().mockResolvedValue({ deletedCount: 0 })
const legacyCollection = vi.fn(() => ({ deleteMany: legacyDeleteMany }))
const mockClient = { ...collection(), create: vi.fn().mockResolvedValue({ _id: "client-1", name: "Condomínio Jardins" }) }
const mockLocation = {
  ...collection(),
  create: vi.fn().mockResolvedValue([
    { _id: "loc-a", name: "Torre A" },
    { _id: "loc-b", name: "Torre B" },
  ]),
}
const mockService = {
  ...collection(),
  create: vi.fn().mockResolvedValue([
    { _id: "svc-cleaning", name: "Limpeza de área comum", category: "Limpeza", estimatedDuration: 120 },
    { _id: "svc-garden", name: "Jardinagem", category: "Manutenção", estimatedDuration: 180 },
  ]),
}
const mockProvider = {
  ...collection(),
  create: vi.fn().mockResolvedValue([
    { _id: "prov-ana", name: "Ana Souza" },
    { _id: "prov-bruno", name: "Bruno Lima" },
  ]),
}
const mockClientServicePrice = collection()
const mockProviderServiceRate = collection()
const mockFinancialAccount = collection()
const mockAuditLog = collection()

vi.mock("@/models/Tenant", () => ({ default: mockTenant }))
vi.mock("@/models/Subscription", () => ({ default: mockSubscription }))
vi.mock("@/models/User", () => ({ default: mockUser }))
vi.mock("@/models/ServiceFact", () => ({ default: mockServiceFact }))
vi.mock("mongoose", () => ({ default: { connection: { collection: legacyCollection } } }))
vi.mock("@/models/Client", () => ({ default: mockClient }))
vi.mock("@/models/Location", () => ({ default: mockLocation }))
vi.mock("@/models/Service", () => ({ default: mockService }))
vi.mock("@/models/Provider", () => ({ Provider: mockProvider }))
vi.mock("@/models/ClientServicePrice", () => ({ default: mockClientServicePrice }))
vi.mock("@/models/ProviderServiceRate", () => ({ default: mockProviderServiceRate }))
vi.mock("@/models/FinancialAccount", () => ({ default: mockFinancialAccount }))
vi.mock("@/models/AuditLog", () => ({ default: mockAuditLog }))

const demoModule = await import("@/lib/demo")

beforeEach(() => {
  vi.clearAllMocks()
  deleteMany.mockResolvedValue({ deletedCount: 0 })
  legacyDeleteMany.mockResolvedValue({ deletedCount: 0 })
  legacyCollection.mockImplementation(() => ({ deleteMany: legacyDeleteMany }))
})

describe("isDemoEmail", () => {
  it("recognises the demo account regardless of case", async () => {
    const { isDemoEmail, DEMO_USER_EMAIL } = demoModule

    expect(isDemoEmail(DEMO_USER_EMAIL)).toBe(true)
    expect(isDemoEmail(DEMO_USER_EMAIL.toUpperCase())).toBe(true)
  })

  it("does not mistake a real account for the demo one", async () => {
    const { isDemoEmail } = demoModule

    expect(isDemoEmail("user@example.com")).toBe(false)
    expect(isDemoEmail("demo@workplanner.test.attacker.com")).toBe(false)
    expect(isDemoEmail("")).toBe(false)
    expect(isDemoEmail(null)).toBe(false)
    expect(isDemoEmail(undefined)).toBe(false)
  })
})

describe("resetDemoTenant", () => {
  // The safety property. This function issues deleteMany across nine
  // collections; an unscoped filter would empty the platform.
  it("scopes every delete to the demo tenant", async () => {
    mockTenant.findOne.mockResolvedValue(DEMO_TENANT)

    const { resetDemoTenant } = demoModule
    await resetDemoTenant()

    expect(deleteMany).toHaveBeenCalled()
    for (const [filter] of deleteMany.mock.calls) {
      expect(filter).toEqual({ tenantId: DEMO_TENANT._id })
    }
  })

  it("looks the tenant up by the demo slug, never by anything caller-supplied", async () => {
    mockTenant.findOne.mockResolvedValue(DEMO_TENANT)

    const { resetDemoTenant, DEMO_TENANT_SLUG } = demoModule
    await resetDemoTenant()

    expect(mockTenant.findOne).toHaveBeenCalledWith({ slug: DEMO_TENANT_SLUG })
  })

  it("does nothing at all when no demo tenant exists", async () => {
    mockTenant.findOne.mockResolvedValue(null)

    const { resetDemoTenant } = demoModule
    const result = await resetDemoTenant()

    expect(result).toBeNull()
    expect(deleteMany).not.toHaveBeenCalled()
    expect(mockClient.create).not.toHaveBeenCalled()
  })

  it("rebuilds the sandbox data after clearing it", async () => {
    mockTenant.findOne.mockResolvedValue(DEMO_TENANT)

    const { resetDemoTenant } = demoModule
    await resetDemoTenant()

    expect(mockClient.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: DEMO_TENANT._id }))
    expect(deleteMany.mock.invocationCallOrder[0]).toBeLessThan(mockClient.create.mock.invocationCallOrder[0]!)
  })
})

describe("resetDemoTenant service facts", () => {
  it("clears the tenant's service facts and leftover legacy appointments, both scoped by tenant", async () => {
    mockTenant.findOne.mockResolvedValue(DEMO_TENANT)

    await demoModule.resetDemoTenant()

    expect(mockServiceFact.deleteMany).toHaveBeenCalledWith({ tenantId: DEMO_TENANT._id })
    expect(legacyCollection).toHaveBeenCalledWith("appointments")
    expect(legacyDeleteMany).toHaveBeenCalledWith({ tenantId: DEMO_TENANT._id })
    expect(legacyDeleteMany.mock.invocationCallOrder[0]).toBeLessThan(mockServiceFact.create.mock.invocationCallOrder[0]!)
  })

  it("seeds four service facts with snapshots, per-line payment and consistent statuses", async () => {
    mockTenant.findOne.mockResolvedValue(DEMO_TENANT)

    await demoModule.resetDemoTenant()

    const [facts] = mockServiceFact.create.mock.calls[0]!
    expect(facts).toHaveLength(4)
    expect(facts.map((f: { status: string }) => f.status)).toEqual(["executed", "executed", "confirmed", "scheduled"])

    for (const fact of facts) {
      expect(fact.tenantId).toBe(DEMO_TENANT._id)
      expect(fact.clientSnapshot).toMatchObject({ _id: "client-1", name: "Condomínio Jardins" })
      expect(fact.locationSnapshot).toMatchObject({ name: expect.stringMatching(/^Torre /) })
      expect(fact.providerSnapshot).toMatchObject({ name: expect.any(String) })
      expect(fact.items).toHaveLength(1)
      expect(fact.items[0]).toMatchObject({
        quantity: 1,
        serviceSnapshot: { name: expect.any(String), category: expect.any(String) },
      })
      expect(fact.totalToCharge).toBe(fact.items[0].unitPrice)
      expect(fact.totalProviderPayment).toBe(fact.items[0].providerPayment)
      expect(fact.profit).toBe(fact.items[0].unitPrice - fact.items[0].providerPayment)
      expect(fact.expenses).toEqual([])
      expect(fact.credits).toEqual([])

      if (fact.status === "executed") {
        expect(fact.paymentStatus).toBe("open")
        expect(fact.executedAt).toBeInstanceOf(Date)
      } else {
        expect(fact.paymentStatus).toBe("not_executed")
        expect(fact.executedAt).toBeUndefined()
      }
    }

    expect(facts[0].items[0]).toMatchObject({ unitPrice: 320, providerPayment: 180, total: 320 })
    expect(facts[1].items[0]).toMatchObject({ unitPrice: 480, providerPayment: 260, total: 480 })
  })
})

describe("ensureDemoTenant", () => {
  it("renames the legacy ServiceFlow demo account instead of creating a second one", async () => {
    mockTenant.findOne.mockResolvedValue(DEMO_TENANT)
    const legacyUser = {
      email: "demo@serviceflow.test",
      save: vi.fn().mockResolvedValue(undefined),
      tenants: [],
      isActive: true,
      password: "",
    }
    const select = vi.fn().mockResolvedValue(legacyUser)
    mockUser.findOne.mockReturnValue({ select })
    mockSubscription.findOneAndUpdate.mockResolvedValue({})

    const { ensureDemoTenant, DEMO_USER_EMAIL } = demoModule
    await ensureDemoTenant()

    expect(mockUser.findOne).toHaveBeenCalledWith({
      email: { $in: [DEMO_USER_EMAIL, "demo@serviceflow.test"] },
    })
    expect(legacyUser.email).toBe("demo@workplanner.test")
    expect(legacyUser.save).toHaveBeenCalled()
  })

  it("never grants the demo user the superadmin role", async () => {
    mockTenant.findOne.mockResolvedValue(DEMO_TENANT)
    const demoUser = { save: vi.fn().mockResolvedValue(undefined), tenants: [], isActive: false, password: "" }
    mockUser.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(demoUser) })
    mockSubscription.findOneAndUpdate.mockResolvedValue({})

    const { ensureDemoTenant } = demoModule
    await ensureDemoTenant()

    // Sandbox admin of the sandbox tenant, and nothing beyond it.
    expect(demoUser.tenants).toEqual([{ tenantId: DEMO_TENANT._id, role: "admin" }])
    expect(JSON.stringify(demoUser.tenants)).not.toContain("superadmin")
  })
})
