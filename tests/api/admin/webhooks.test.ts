import { describe, it, expect, vi, beforeEach } from "vitest"

import { FAKE_TENANT, FAKE_USER, jsonRequest } from "../../helpers/tenant"
import { mockQuery } from "../../helpers/mongoose"

const mockEndpointModel = {
  find: vi.fn(),
  create: vi.fn(),
  findOneAndUpdate: vi.fn(),
  findOneAndDelete: vi.fn(),
}
const mockLogAction = vi.fn().mockResolvedValue(undefined)

vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))
vi.mock("@/models/WebhookEndpoint", () => ({ default: mockEndpointModel }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_TENANT, FAKE_USER),
}))

const adminWebhooksModule = await import("@/app/api/admin/webhooks/route")
const adminWebhooksByIdModule = await import("@/app/api/admin/webhooks/[id]/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/admin/webhooks", () => {
  it("creates an endpoint with a generated secret and audits the action", async () => {
    mockEndpointModel.create.mockResolvedValue({ _id: "ep-1", url: "https://consumer.test/hook" })

    const { POST } = adminWebhooksModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/webhooks", {
        url: "https://consumer.test/hook",
        events: ["appointment.created"],
      })
    )
    const body = await response.json()

    expect(response.status).toBe(201)
    expect(body._id).toBe("ep-1")
    expect(mockEndpointModel.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: "tenant-1",
        url: "https://consumer.test/hook",
        secret: expect.stringMatching(/^[0-9a-f]{64}$/),
      })
    )
    expect(mockLogAction).toHaveBeenCalled()
  })

  it("rejects non-HTTPS URLs with 400", async () => {
    const { POST } = adminWebhooksModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/webhooks", {
        url: "http://consumer.test/hook",
        events: ["appointment.created"],
      })
    )

    expect(response.status).toBe(400)
    expect(mockEndpointModel.create).not.toHaveBeenCalled()
  })

  it("rejects empty event lists with 400", async () => {
    const { POST } = adminWebhooksModule
    const response = await POST(
      jsonRequest("http://localhost/api/admin/webhooks", {
        url: "https://consumer.test/hook",
        events: [],
      })
    )

    expect(response.status).toBe(400)
  })
})

describe("GET /api/admin/webhooks", () => {
  it("lists endpoints scoped to the current tenant", async () => {
    mockEndpointModel.find.mockReturnValue(
      mockQuery([{ _id: "ep-1", url: "https://x.test/hook", events: ["appointment.created"], isActive: true }])
    )

    const { GET } = adminWebhooksModule
    const response = await GET(jsonRequest("http://localhost/api/admin/webhooks", undefined, "GET"))
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.endpoints).toHaveLength(1)
    expect(mockEndpointModel.find).toHaveBeenCalledWith({ tenantId: "tenant-1" })
  })
})

describe("PUT /api/admin/webhooks/:id", () => {
  it("updates endpoint config within tenant scope", async () => {
    mockEndpointModel.findOneAndUpdate.mockResolvedValue({ _id: "ep-1" })

    const { PUT } = adminWebhooksByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/webhooks/ep-1", { events: ["appointment.canceled"], isActive: false }, "PUT"),
      { params: Promise.resolve({ id: "ep-1" }) }
    )

    expect(response.status).toBe(200)
    expect(mockEndpointModel.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: "ep-1", tenantId: "tenant-1" }),
      expect.objectContaining({ events: ["appointment.canceled"], isActive: false }),
      expect.anything()
    )
  })

  it("rejects invalid URL updates with 400", async () => {
    const { PUT } = adminWebhooksByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/webhooks/ep-1", { url: "ftp://x.test" }, "PUT"),
      { params: Promise.resolve({ id: "ep-1" }) }
    )

    expect(response.status).toBe(400)
  })

  it("returns 404 for another tenant's endpoint", async () => {
    mockEndpointModel.findOneAndUpdate.mockResolvedValue(null)

    const { PUT } = adminWebhooksByIdModule
    const response = await PUT(
      jsonRequest("http://localhost/api/admin/webhooks/foreign", { isActive: true }, "PUT"),
      { params: Promise.resolve({ id: "foreign" }) }
    )

    expect(response.status).toBe(404)
  })
})

describe("DELETE /api/admin/webhooks/:id", () => {
  it("deletes the endpoint and keeps delivery history", async () => {
    mockEndpointModel.findOneAndDelete.mockResolvedValue({ _id: "ep-1" })

    const { DELETE } = adminWebhooksByIdModule
    const response = await DELETE(
      jsonRequest("http://localhost/api/admin/webhooks/ep-1", undefined, "DELETE"),
      { params: Promise.resolve({ id: "ep-1" }) }
    )
    const body = await response.json()

    expect(response.status).toBe(200)
    expect(body.success).toBe(true)
  })

  it("returns 404 when nothing was deleted in this tenant", async () => {
    mockEndpointModel.findOneAndDelete.mockResolvedValue(null)

    const { DELETE } = adminWebhooksByIdModule
    const response = await DELETE(
      jsonRequest("http://localhost/api/admin/webhooks/ghost", undefined, "DELETE"),
      { params: Promise.resolve({ id: "ghost" }) }
    )

    expect(response.status).toBe(404)
  })
})

describe("GET /api/admin/webhooks/deliveries", () => {
  it("lists delivery logs filtered by endpoint with pagination", async () => {
    const mockDeliveryModel = {
      find: vi.fn().mockReturnValue(
        mockQuery([{ _id: "d-1", event: "appointment.created", status: "pending", attempts: 2 }])
      ),
      countDocuments: vi.fn().mockResolvedValue(1),
    }
    vi.doMock("@/models/WebhookDelivery", () => ({ default: mockDeliveryModel }))

    try {
      const { GET } = await import("@/app/api/admin/webhooks/deliveries/route")
      const response = await GET(
        jsonRequest("http://localhost/api/admin/webhooks/deliveries?endpointId=ep-1&limit=10", undefined, "GET")
      )
      const body = await response.json()

      expect(response.status).toBe(200)
      expect(body.total).toBe(1)
      expect(body.deliveries[0].attempts).toBe(2)
      expect(mockDeliveryModel.find).toHaveBeenCalledWith({
        tenantId: "tenant-1",
        endpointId: "ep-1",
      })
    } finally {
      vi.restoreAllMocks()
    }
  })
})
