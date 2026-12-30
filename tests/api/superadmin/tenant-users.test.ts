import { describe, it, expect, vi, beforeEach } from "vitest"
import { jsonRequest } from "../../helpers/tenant"

const mockConnectDB = vi.fn()

const mockTenant = { find: vi.fn(), findOne: vi.fn(), findById: vi.fn() }

const makeUser = (overrides: Record<string, unknown> = {}) => ({
  _id: "user-1",
  name: "Ana",
  email: "ana@test.com",
  isActive: true,
  activeTenant: "t1",
  tenants: [{ tenantId: "t1", role: "admin", status: "active", joinedAt: new Date() }],
  save: vi.fn().mockResolvedValue(undefined),
  ...overrides,
})

const mockUser = {
  findById: vi.fn().mockResolvedValue(makeUser()),
  findOne: vi.fn().mockResolvedValue(makeUser()),
  find: vi.fn().mockReturnValue({
    select: vi.fn().mockReturnValue({
      lean: vi.fn().mockResolvedValue([
        {
          _id: "user-1",
          name: "Ana",
          email: "ana@test.com",
          isActive: true,
          activeTenant: "t1",
          tenants: [{ tenantId: "t1", role: "admin", status: "active", joinedAt: new Date() }],
        },
      ]),
    }),
  }),
}

const mockSession = { find: vi.fn() }

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withSuperAdmin: (req: unknown, handler: (req: unknown, user: unknown) => unknown) =>
    handler(req, { id: "superadmin-1", email: "super@test.com", roles: [{ tenantId: "tenant-1", role: "superadmin" }] }),
}))
vi.mock("@/models/Tenant", () => ({ default: mockTenant }))
vi.mock("@/models/User", () => ({ default: mockUser }))

const tenantUsersModule = await import("@/app/api/superadmin/companies/[id]/users/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/superadmin/companies/[id]/users", () => {
  it("lists users in a tenant with their membership info", async () => {
    mockTenant.findById.mockResolvedValue({ _id: "t1", name: "Acme" })

    const { GET } = tenantUsersModule
    const response = await GET(jsonRequest("http://localhost/api/superadmin/companies/t1/users", undefined, "GET"), {
      params: { id: "t1" } as any,
    })
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.users).toHaveLength(1)
    expect(body.users[0].email).toBe("ana@test.com")
    expect(body.users[0].membership.role).toBe("admin")
  })

  it("returns 404 when tenant not found", async () => {
    mockTenant.findById.mockResolvedValue(null)

    const { GET } = tenantUsersModule
    const response = await GET(jsonRequest("http://localhost/api/superadmin/companies/t99/users", undefined, "GET"), {
      params: { id: "t99" } as any,
    })
    const body = await response.json()

    expect(response.status).toBe(404)
    expect(body.error).toBe("Empresa não encontrada")
  })
})

describe("POST /api/superadmin/companies/[id]/users", () => {
  it("adds an existing account with password as active member", async () => {
    mockTenant.findById.mockResolvedValue({ _id: "t1", name: "Acme" })

    const existingUser = makeUser({
      _id: "user-2",
      name: "João",
      email: "joao@test.com",
      password: "hash",
      isActive: true,
      tenants: [],
    })
    mockUser.findOne.mockResolvedValue(existingUser)

    const { POST } = tenantUsersModule
    const response = await POST(
      jsonRequest("http://localhost/api/superadmin/companies/t1/users", { email: "joao@test.com", role: "provider" }),
      { params: { id: "t1" } as any }
    )
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.user.email).toBe("joao@test.com")
    expect(body.user.membership.role).toBe("provider")
    expect(body.user.membership.status).toBe("active")
  })

  it("invites an existing account without a password", async () => {
    mockTenant.findById.mockResolvedValue({ _id: "t1", name: "Acme" })

    const existingUser = makeUser({
      _id: "user-3",
      name: "Maria",
      email: "maria@test.com",
      password: undefined,
      isActive: true,
      tenants: [],
    })
    mockUser.findOne.mockResolvedValue(existingUser)

    const { POST } = tenantUsersModule
    const response = await POST(
      jsonRequest("http://localhost/api/superadmin/companies/t1/users", { email: "maria@test.com", role: "admin" }),
      { params: { id: "t1" } as any }
    )
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.user.email).toBe("maria@test.com")
    expect(body.user.membership.status).toBe("invited")
    expect(body.user.membership.inviteTokenHash).toHaveLength(64)
  })

  it("rejects a duplicate membership", async () => {
    mockTenant.findById.mockResolvedValue({ _id: "t1", name: "Acme" })

    const existingUser = makeUser({
      _id: "user-4",
      name: "Pedro",
      email: "pedro@test.com",
      password: "hash",
      isActive: true,
      tenants: [{ tenantId: "t1", role: "admin", status: "active" }],
    })
    mockUser.findOne.mockResolvedValue(existingUser)

    const { POST } = tenantUsersModule
    const response = await POST(
      jsonRequest("http://localhost/api/superadmin/companies/t1/users", { email: "pedro@test.com", role: "provider" }),
      { params: { id: "t1" } as any }
    )
    const body = await response.json()

    expect(response.status).toBe(409)
    expect(body.error).toBe("Este usuário já pertence à empresa")
  })

  it("rejects a globally inactive account", async () => {
    mockTenant.findById.mockResolvedValue({ _id: "t1", name: "Acme" })

    const existingUser = makeUser({
      _id: "user-5",
      name: "Inativo",
      email: "inativo@test.com",
      password: "hash",
      isActive: false,
      tenants: [],
    })
    mockUser.findOne.mockResolvedValue(existingUser)

    const { POST } = tenantUsersModule
    const response = await POST(
      jsonRequest("http://localhost/api/superadmin/companies/t1/users", { email: "inativo@test.com", role: "provider" }),
      { params: { id: "t1" } as any }
    )
    const body = await response.json()

    expect(response.status).toBe(409)
    expect(body.error).toBe("Esta conta está desativada. Reative a conta antes de vinculá-la.")
  })
})