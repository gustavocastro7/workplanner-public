import { describe, it, expect, vi, beforeEach } from "vitest"

import { jsonRequest } from "../../helpers/tenant"

const mockConnectDB = vi.fn()
const mockTenant = { findByIdAndUpdate: vi.fn() }
const mockSubscription = { findOneAndUpdate: vi.fn() }
const FAKE_SUPERADMIN_USER = { id: "user-1" }
const mockLogAction = vi.fn().mockResolvedValue(undefined)

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/middleware/tenant", () => ({
  withSuperAdmin: (req: unknown, handler: (req: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_SUPERADMIN_USER),
}))
vi.mock("@/models/Tenant", () => ({ default: mockTenant }))
vi.mock("@/models/Subscription", () => ({ default: mockSubscription }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))

const superadminCompaniesByIdPaymentsModule = await import("@/app/api/superadmin/companies/[id]/payments/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/superadmin/companies/[id]/payments", () => {
  it("activates the subscription and tenant after a valid manual payment", async () => {
    mockSubscription.findOneAndUpdate.mockResolvedValue({ status: "active" })
    mockTenant.findByIdAndUpdate.mockResolvedValue({ _id: "t1", subscriptionStatus: "active" })

    const { POST } = superadminCompaniesByIdPaymentsModule
    const response = await POST(
      jsonRequest("http://localhost/api/superadmin/companies/t1/payments", { method: "pix" }),
      { params: Promise.resolve({ id: "t1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.tenant.subscriptionStatus).toBe("active")
    expect(mockSubscription.findOneAndUpdate).toHaveBeenCalledWith(
      { tenantId: "t1" },
      expect.objectContaining({ status: "active", paymentMethod: "manual" }),
      expect.objectContaining({ upsert: true })
    )
    // D-012: a manual payment leaves no processor record, so the audit entry
    // is the only evidence it was registered.
    expect(mockLogAction).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: FAKE_SUPERADMIN_USER.id,
        action: "financial_transaction",
        entity: "Subscription",
        newData: expect.objectContaining({ method: "pix", status: "active" }),
      })
    )
  })

  it("does not log a rejected payment method", async () => {
    const { POST } = superadminCompaniesByIdPaymentsModule
    const response = await POST(
      jsonRequest("http://localhost/api/superadmin/companies/t1/payments", { method: "bitcoin" }),
      { params: Promise.resolve({ id: "t1" }) }
    )

    expect(response.status).toBe(400)
    expect(mockLogAction).not.toHaveBeenCalled()
  })

  it("rejects an invalid payment method", async () => {
    const { POST } = superadminCompaniesByIdPaymentsModule
    const response = await POST(
      jsonRequest("http://localhost/api/superadmin/companies/t1/payments", { method: "bitcoin" }),
      { params: Promise.resolve({ id: "t1" }) }
    )

    expect(response.status).toBe(400)
    expect(mockSubscription.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it("returns 404 when the company does not exist", async () => {
    mockSubscription.findOneAndUpdate.mockResolvedValue({})
    mockTenant.findByIdAndUpdate.mockResolvedValue(null)

    const { POST } = superadminCompaniesByIdPaymentsModule
    const response = await POST(
      jsonRequest("http://localhost/api/superadmin/companies/missing/payments", { method: "cash" }),
      { params: Promise.resolve({ id: "missing" }) }
    )

    expect(response.status).toBe(404)
  })
})
