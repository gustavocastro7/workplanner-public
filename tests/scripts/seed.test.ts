import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

const BETA_TENANT = { _id: "beta-tenant-id", name: "Empresa Beta", slug: "beta-teste" }
const BETA_EMAIL = "beta@example.com"

const mockTenant = { findOne: vi.fn(), create: vi.fn() }
const mockSubscription = { findOneAndUpdate: vi.fn() }
const mockUser = { findOne: vi.fn(), create: vi.fn() }

vi.mock("mongoose", () => ({ default: { disconnect: vi.fn() } }))
vi.mock("../../src/lib/db.ts", () => ({ connectDB: vi.fn() }))
vi.mock("../../src/models/Tenant.ts", () => ({ default: mockTenant }))
vi.mock("../../src/models/Subscription.ts", () => ({ default: mockSubscription }))
vi.mock("../../src/models/User.ts", () => ({ default: mockUser }))
vi.mock("../../src/lib/demo.ts", () => ({
  DEMO_USER_EMAIL: "demo@workplanner.test",
  DEMO_USER_PASSWORD: "demo1234",
  ensureDemoTenant: vi.fn().mockResolvedValue({ _id: "demo-tenant-id", name: "Demo Serviços" }),
}))

function existingUser(overrides: Record<string, unknown> = {}) {
  const doc = {
    save: vi.fn().mockResolvedValue(undefined),
    isActive: true,
    activeTenant: BETA_TENANT._id,
    password: "already-hashed",
    tenants: [{ tenantId: BETA_TENANT._id, role: "admin" }] as Array<{ tenantId: unknown; role: string }>,
    ...overrides,
  }
  mockUser.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(doc) })
  return doc
}

const scriptsSeedModule = await import("../../scripts/seed.ts")

beforeEach(() => {
  vi.clearAllMocks()
  mockTenant.create.mockResolvedValue(BETA_TENANT)
  mockSubscription.findOneAndUpdate.mockResolvedValue({})
  mockUser.create.mockResolvedValue({ _id: "beta-user-id" })
  mockUser.findOne.mockReturnValue({ select: vi.fn().mockResolvedValue(null) })
  delete process.env.BETA_USER_PASSWORD
})

afterEach(() => {
  delete process.env.BETA_USER_PASSWORD
})

describe("seedBetaUser", () => {
  it("creates the beta user as admin of a dedicated tenant", async () => {
    process.env.BETA_USER_PASSWORD = "a-real-password"

    const { seedBetaUser, BETA_TENANT_SLUG } = scriptsSeedModule
    await seedBetaUser()

    expect(mockTenant.findOne).toHaveBeenCalledWith({ slug: BETA_TENANT_SLUG })
    expect(mockUser.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: BETA_EMAIL,
        isActive: true,
        tenants: [{ tenantId: BETA_TENANT._id, role: "admin" }],
        activeTenant: BETA_TENANT._id,
      }),
    )
  })

  it("never overwrites the password of an existing beta user", async () => {
    process.env.BETA_USER_PASSWORD = "a-real-password"
    mockTenant.findOne.mockResolvedValue(BETA_TENANT)
    const doc = existingUser({
      isActive: true,
      tenants: [{ tenantId: BETA_TENANT._id, role: "admin" }],
    })

    const { seedBetaUser } = scriptsSeedModule
    await seedBetaUser()

    expect(mockUser.create).not.toHaveBeenCalled()
    expect(doc.password).toBe("already-hashed")
    expect(doc.save).not.toHaveBeenCalled()
  })

  it("restores the admin role if an existing beta user lost it", async () => {
    process.env.BETA_USER_PASSWORD = "a-real-password"
    mockTenant.findOne.mockResolvedValue(BETA_TENANT)
    const doc = existingUser({ isActive: false, tenants: [] })

    const { seedBetaUser } = scriptsSeedModule
    await seedBetaUser()

    expect(doc.tenants).toEqual([{ tenantId: BETA_TENANT._id, role: "admin" }])
    expect(doc.password).toBe("already-hashed")
    expect(doc.save).toHaveBeenCalled()
  })

  it("never grants the beta user the superadmin role", async () => {
    process.env.BETA_USER_PASSWORD = "a-real-password"

    const { seedBetaUser } = scriptsSeedModule
    await seedBetaUser()

    const payload = mockUser.create.mock.calls[0]![0]
    expect(JSON.stringify(payload.tenants)).not.toContain("superadmin")
  })

  it("reuses an existing beta tenant instead of creating a second one", async () => {
    process.env.BETA_USER_PASSWORD = "a-real-password"
    mockTenant.findOne.mockResolvedValue(BETA_TENANT)

    const { seedBetaUser } = scriptsSeedModule
    await seedBetaUser()

    expect(mockTenant.create).not.toHaveBeenCalled()
    expect(mockUser.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenants: [{ tenantId: BETA_TENANT._id, role: "admin" }] }),
    )
  })

  it("refuses to run without an operator-supplied password", async () => {
    const { seedBetaUser } = scriptsSeedModule

    await expect(seedBetaUser()).rejects.toThrow(/BETA_USER_PASSWORD/)
    expect(mockUser.create).not.toHaveBeenCalled()
  })
})
