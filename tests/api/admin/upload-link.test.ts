import { describe, it, expect, vi, beforeEach } from "vitest"
import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"

const mockSignUploadToken = vi.fn()
const mockServiceFact = { findOne: vi.fn() }
const mockProvider = { findOne: vi.fn() }

vi.mock("@/lib/upload-token", () => ({
  signUploadToken: (...args: unknown[]) => mockSignUploadToken(...args),
}))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_TENANT, { id: "user-1" }),
}))
vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))
vi.mock("@/models/ServiceFact", () => ({ default: mockServiceFact }))
vi.mock("@/models/Provider", () => ({ Provider: mockProvider }))

const { POST } = await import("@/app/api/admin/appointments/[id]/upload-link/route")

beforeEach(() => {
  vi.clearAllMocks()
  mockSignUploadToken.mockReturnValue("mock_token_12345")
  mockServiceFact.findOne.mockResolvedValue({
    tenantId: FAKE_TENANT._id,
    providerId: "prov1",
    clientSnapshot: { _id: "client1", name: "Test Client", phone: "phone1" },
    locationSnapshot: { _id: "loc1", name: "Test Location" },
    providerSnapshot: { _id: "prov1", name: "Test Provider" },
  })
  mockProvider.findOne.mockResolvedValue({ _id: "prov1" })
})

describe("POST /api/admin/appointments/[id]/upload-link", () => {
  it("returns magic link token for valid appointment", async () => {
    const response = await POST(
      jsonRequest("http://localhost/api/admin/appointments/apt1/upload-link", {}, "POST"),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.token).toBe("mock_token_12345")
    expect(body.URL).toContain("/upload/")
  })

  it("404s for invalid appointment", async () => {
    mockServiceFact.findOne.mockResolvedValue(null)
    const response = await POST(
      jsonRequest("http://localhost/api/admin/appointments/apt1/upload-link", {}, "POST"),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(404)
  })
})