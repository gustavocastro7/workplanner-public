import { describe, it, expect, vi, beforeEach } from "vitest"

import { jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockConnectDB = vi.fn()
const mockTenant = { find: vi.fn(), findOne: vi.fn(), create: vi.fn(), findByIdAndUpdate: vi.fn() }
const mockSubscription = { find: vi.fn(), create: vi.fn(), findOneAndUpdate: vi.fn() }
const mockUser = { findOne: vi.fn() }
const mockServiceFact = { updateMany: vi.fn() }
const FAKE_SUPERADMIN_USER = { id: "user-1" }

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withSuperAdmin: (req: unknown, handler: (req: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_SUPERADMIN_USER),
}))
vi.mock("@/models/Tenant", () => ({ default: mockTenant }))
vi.mock("@/models/Subscription", () => ({ default: mockSubscription }))
vi.mock("@/models/User", () => ({ default: mockUser }))
vi.mock("@/models/ServiceFact", () => ({ default: mockServiceFact }))

const superadminCompaniesModule = await import("@/app/api/superadmin/companies/route")
const superadminCompaniesByIdModule = await import("@/app/api/superadmin/companies/[id]/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("GET /api/superadmin/companies", () => {
  it("lists all tenants across the platform, joined with their subscription", async () => {
    mockTenant.find.mockReturnValue(mockQuery([{ _id: "t1", name: "Acme" }]))
    mockSubscription.find.mockReturnValue(mockQuery([{ tenantId: "t1", status: "active" }]))

    const { GET } = superadminCompaniesModule
    const response = await GET(jsonRequest("http://localhost/api/superadmin/companies", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.companies).toHaveLength(1)
  })
})

describe("POST /api/superadmin/companies", () => {
  it("creates a tenant with a trial subscription", async () => {
    mockTenant.findOne.mockResolvedValue(null)
    mockTenant.create.mockResolvedValue({ _id: "t1", name: "Acme" })
    mockSubscription.create.mockResolvedValue({ _id: "s1" })

    const { POST } = superadminCompaniesModule
    const response = await POST(
      jsonRequest("http://localhost/api/superadmin/companies", { name: "Acme", contactEmail: "a@acme.test" })
    )
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body.adminCreated).toBe(false)
    expect(mockSubscription.create).toHaveBeenCalledWith(expect.objectContaining({ status: "trial", tenantId: "t1" }))
  })

  it("rejects a company missing required fields", async () => {
    const { POST } = superadminCompaniesModule
    const response = await POST(jsonRequest("http://localhost/api/superadmin/companies", { name: "Acme" }))

    expect(response.status).toBe(400)
    expect(mockTenant.create).not.toHaveBeenCalled()
  })
})

describe("PUT /api/superadmin/companies/[id] (FR-032 suspension cascade)", () => {
  it("cancels future non-executed appointments when suspending", async () => {
    mockTenant.findByIdAndUpdate.mockResolvedValue({ _id: "t1", subscriptionStatus: "suspended" })
    mockSubscription.findOneAndUpdate.mockResolvedValue({})
    mockServiceFact.updateMany.mockResolvedValue({ modifiedCount: 4 })

    const { PUT } = superadminCompaniesByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/superadmin/companies/t1", { subscriptionStatus: "suspended" }, "PUT"),
      { params: Promise.resolve({ id: "t1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.canceledAppointments).toBe(4)
    expect(mockServiceFact.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "t1", status: { $nin: ["executed", "canceled"] } }),
      { $set: { status: "canceled" } }
    )
  })

  it("does not cancel appointments when only moving to active", async () => {
    mockTenant.findByIdAndUpdate.mockResolvedValue({ _id: "t1", subscriptionStatus: "active" })
    mockSubscription.findOneAndUpdate.mockResolvedValue({})

    const { PUT } = superadminCompaniesByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/superadmin/companies/t1", { subscriptionStatus: "active" }, "PUT"),
      { params: Promise.resolve({ id: "t1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.canceledAppointments).toBe(0)
    expect(mockServiceFact.updateMany).not.toHaveBeenCalled()
  })

  it("rejects an invalid subscriptionStatus", async () => {
    const { PUT } = superadminCompaniesByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/superadmin/companies/t1", { subscriptionStatus: "bogus" }, "PUT"),
      { params: Promise.resolve({ id: "t1" }) }
    )

    expect(response.status).toBe(400)
  })
})
