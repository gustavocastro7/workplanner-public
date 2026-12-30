import { describe, it, expect, vi, beforeEach } from "vitest"

const mockSubscription = { find: vi.fn() }
const mockTenant = { findByIdAndUpdate: vi.fn() }
const mockSendEmail = vi.fn()

vi.mock("@/models/Subscription", () => ({ default: mockSubscription }))
vi.mock("@/models/Tenant", () => ({ default: mockTenant }))
vi.mock("@/lib/email", () => ({ sendEmail: mockSendEmail }))

const subscriptionsModule = await import("@/lib/subscriptions")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("checkExpiredSubscriptions", () => {
  it("flips expired subscriptions to overdue and notifies the tenant contact", async () => {
    const subscription = {
      tenantId: "t1",
      status: "active",
      currentPeriodEnd: new Date("2020-01-01"),
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockSubscription.find.mockResolvedValue([subscription])
    mockTenant.findByIdAndUpdate.mockResolvedValue({ contactEmail: "a@acme.test", name: "Acme" })
    mockSendEmail.mockResolvedValue({ success: true })

    const { checkExpiredSubscriptions } = subscriptionsModule
    const results = await checkExpiredSubscriptions()

    expect(subscription.status).toBe("overdue")
    expect(subscription.save).toHaveBeenCalled()
    expect(mockTenant.findByIdAndUpdate).toHaveBeenCalledWith("t1", { subscriptionStatus: "overdue" }, { new: true })
    expect(mockSendEmail).toHaveBeenCalled()
    expect(results).toEqual([{ tenantId: "t1", notified: true }])
  })

  it("skips notification when the tenant has no contact email", async () => {
    const subscription = {
      tenantId: "t1",
      status: "trial",
      currentPeriodEnd: new Date("2020-01-01"),
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockSubscription.find.mockResolvedValue([subscription])
    mockTenant.findByIdAndUpdate.mockResolvedValue({ contactEmail: "" })

    const { checkExpiredSubscriptions } = subscriptionsModule
    const results = await checkExpiredSubscriptions()

    expect(mockSendEmail).not.toHaveBeenCalled()
    expect(results).toEqual([{ tenantId: "t1", notified: false }])
  })
})
