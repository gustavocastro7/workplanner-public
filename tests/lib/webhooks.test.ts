import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { mockQuery } from "../helpers/mongoose"

const mockEndpointModel = { find: vi.fn() }
const mockDeliveryModel = {
  insertMany: vi.fn().mockResolvedValue([]),
  find: vi.fn(),
}

vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))
vi.mock("@/models/WebhookEndpoint", () => ({ default: mockEndpointModel }))

vi.mock("@/models/WebhookDelivery", () => ({ default: mockDeliveryModel }))

const webhooksModule = await import("@/lib/webhooks")

beforeEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("signature helpers", () => {
  it("signPayload is deterministic and sensitive to payload and secret", async () => {
    const { signPayload } = webhooksModule
    const payload = JSON.stringify({ test: "data" })
    const secret = "my_super_secret_key"

    const signature = signPayload(payload, secret)
    expect(signature).toBe(signPayload(payload, secret))
    expect(signature).not.toBe(signPayload(JSON.stringify({ test: "data2" }), secret))
    expect(signature).not.toBe(signPayload(payload, "different_secret"))
  })

  it("verifySignature accepts a valid header and rejects tampering", async () => {
    const { buildSignatureHeader, verifySignature } = webhooksModule
    const body = JSON.stringify({ hello: "world" })
    const secret = "s3cret"
    const timestamp = Math.floor(Date.now() / 1000).toString()
    const eventId = "evt_123_abc"

    const header = buildSignatureHeader(eventId, timestamp, body, secret)

    expect(verifySignature(body, header, secret)).toBe(true)
    expect(verifySignature(JSON.stringify({ hello: "tampered" }), header, secret)).toBe(false)
    expect(verifySignature(body, "t=1,v1=deadbeef,event=x", secret)).toBe(false)
    expect(verifySignature(body, "malformed", secret)).toBe(false)
    expect(verifySignature(body, header, "wrong_secret")).toBe(false)
  })

  it("isTimestampFresh enforces the replay window", async () => {
    const { isTimestampFresh } = webhooksModule
    const now = Math.floor(Date.now() / 1000).toString()

    expect(isTimestampFresh(now)).toBe(true)
    expect(isTimestampFresh((Number(now) - 301).toString())).toBe(false)
    expect(isTimestampFresh("not-a-number")).toBe(false)
  })

  it("generateEventId produces unique svix-style ids", async () => {
    const { generateEventId } = webhooksModule
    const id = generateEventId()

    expect(id).toMatch(/^evt_\d+_[0-9a-f]{16}$/)
    expect(id).not.toBe(generateEventId())
  })
})

describe("dispatchWebhook", () => {
  it("creates pending deliveries only for matching active endpoints", async () => {
    const { dispatchWebhook } = webhooksModule
    mockEndpointModel.find.mockResolvedValue([{ _id: "ep-1" }, { _id: "ep-2" }])

    await dispatchWebhook("tenant-1", "appointment.created", { appointmentId: "apt-1" })

    expect(mockEndpointModel.find).toHaveBeenCalledWith({
      tenantId: "tenant-1",
      isActive: true,
      events: "appointment.created",
    })
    const inserted = mockDeliveryModel.insertMany.mock.calls[0][0]
    expect(inserted).toHaveLength(2)
    expect(inserted[0].status).toBe("pending")
    expect(inserted[0].eventId).toMatch(/^evt_/)
    expect(inserted[0].event).toBe("appointment.created")
  })

  it("does nothing when no endpoint subscribes to the event", async () => {
    const { dispatchWebhook } = webhooksModule
    mockEndpointModel.find.mockResolvedValue([])

    await dispatchWebhook("tenant-1", "appointment.created", {})

    expect(mockDeliveryModel.insertMany).not.toHaveBeenCalled()
  })
})

describe("processDeliveries", () => {
  function makeDelivery(overrides: Record<string, unknown> = {}) {
    return {
      eventId: "evt_1",
      event: "appointment.created",
      payload: { appointmentId: "apt-1" },
      status: "pending",
      attempts: 0,
      statusCode: undefined,
      error: undefined,
      nextAttemptAt: new Date(),
      endpointId: { url: "https://consumer.test/hook", secret: "s3cret", isActive: true },
      save: vi.fn().mockResolvedValue(undefined),
      ...overrides,
    }
  }

  it("delivers successfully and records status + response code", async () => {
    const { processDeliveries } = webhooksModule
    const delivery = makeDelivery()
    mockDeliveryModel.find.mockReturnValue(mockQuery([delivery]))
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
    vi.stubGlobal("fetch", fetchMock)

    const processed = await processDeliveries()

    expect(processed).toBe(1)
    expect(fetchMock).toHaveBeenCalledWith(
      "https://consumer.test/hook",
      expect.objectContaining({ method: "POST" })
    )
    const options = fetchMock.mock.calls[0][1]
    expect(options.headers["X-WorkPlanner-Signature"]).toMatch(/^t=\d+,v1=[0-9a-f]{64},event=evt_1$/)
    expect(delivery.status).toBe("success")
    expect(delivery.statusCode).toBe(200)
    expect(delivery.attempts).toBe(1)
    expect(delivery.save).toHaveBeenCalled()
  })

  it("schedules an exponential backoff retry after failure", async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date("2026-03-10T12:00:00Z"))
      const { processDeliveries } = webhooksModule
      const delivery = makeDelivery()
      mockDeliveryModel.find.mockReturnValue(mockQuery([delivery]))
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")))

      await processDeliveries()

      expect(delivery.attempts).toBe(1)
      expect(delivery.error).toContain("ECONNREFUSED")
      expect(delivery.nextAttemptAt?.getTime()).toBe(Date.now() + 60 * 1000)
    } finally {
      vi.useRealTimers()
    }
  })

  it("dead-letters after max attempts instead of scheduling another retry", async () => {
    const { processDeliveries, MAX_ATTEMPTS } = webhooksModule
    const delivery = makeDelivery({ attempts: MAX_ATTEMPTS - 1 })
    mockDeliveryModel.find.mockReturnValue(mockQuery([delivery]))
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")))

    await processDeliveries()

    expect(delivery.attempts).toBe(MAX_ATTEMPTS)
    expect(delivery.status).toBe("failed")
    expect(delivery.nextAttemptAt).toBeDefined()
  })

  it("marks deliveries for disabled endpoints as failed without fetching", async () => {
    const { processDeliveries } = webhooksModule
    const delivery = makeDelivery({ endpointId: { url: "https://x.test", secret: "s", isActive: false } })
    mockDeliveryModel.find.mockReturnValue(mockQuery([delivery]))
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    await processDeliveries()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(delivery.status).toBe("failed")
    expect(delivery.error).toMatch(/disabled/i)
  })

  it("only picks up due pending deliveries under the attempt cap", async () => {
    const { processDeliveries, MAX_ATTEMPTS } = webhooksModule
    mockDeliveryModel.find.mockReturnValue(mockQuery([]))
    vi.stubGlobal("fetch", vi.fn())

    await processDeliveries()

    expect(mockDeliveryModel.find).toHaveBeenCalledWith({
      status: "pending",
      nextAttemptAt: { $lte: expect.any(Date) },
      attempts: { $lt: MAX_ATTEMPTS },
    })
  })
})
