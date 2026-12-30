import crypto from "crypto"
import { connectDB } from "@/lib/db"
import WebhookEndpoint from "@/models/WebhookEndpoint"
import WebhookDelivery from "@/models/WebhookDelivery"

export const MAX_ATTEMPTS = 6

// Backoff between attempts: immediate, 1m, 5m, 15m, 1h, 6h, 24h
export const RETRY_DELAYS_MS = [
  0,
  60 * 1000,
  5 * 60 * 1000,
  15 * 60 * 1000,
  60 * 60 * 1000,
  6 * 60 * 60 * 1000,
  24 * 60 * 60 * 1000,
]

export function generateEventId(): string {
  return `evt_${Date.now()}_${crypto.randomBytes(8).toString("hex")}`
}

export function signPayload(payload: string, secret: string): string {
  const hmac = crypto.createHmac("sha256", secret)
  hmac.update(payload)
  return hmac.digest("hex")
}

export function buildSignatureHeader(
  eventId: string,
  timestamp: string,
  payloadString: string,
  secret: string
): string {
  const signature = signPayload(`${eventId}.${timestamp}.${payloadString}`, secret)
  return `t=${timestamp},v1=${signature},event=${eventId}`
}

export function verifySignature(
  payloadString: string,
  signatureHeader: string,
  secret: string
): boolean {
  const parts = signatureHeader.split(",").reduce<Record<string, string>>((acc, part) => {
    const [key, value] = part.split("=")
    if (key && value) acc[key.trim()] = value.trim()
    return acc
  }, {})

  const timestamp = parts["t"]
  const receivedSignature = parts["v1"]
  const eventId = parts["event"]

  if (!timestamp || !receivedSignature || !eventId) return false

  const expectedSignature = signPayload(`${eventId}.${timestamp}.${payloadString}`, secret)

  const a = Buffer.from(expectedSignature, "hex")
  const b = Buffer.from(receivedSignature, "hex")
  if (a.length !== b.length) return false

  return crypto.timingSafeEqual(a, b)
}

export function isTimestampFresh(timestamp: string, toleranceSeconds = 300): boolean {
  const ts = Number(timestamp)
  if (!Number.isFinite(ts)) return false
  return Math.abs(Date.now() / 1000 - ts) <= toleranceSeconds
}

export async function dispatchWebhook(tenantId: string, event: string, payload: any) {
  await connectDB()

  const endpoints = await WebhookEndpoint.find({
    tenantId,
    isActive: true,
    events: event,
  })

  if (endpoints.length === 0) return

  const deliveries = endpoints.map((endpoint) => ({
    tenantId,
    endpointId: endpoint._id,
    eventId: generateEventId(),
    event,
    payload,
    status: "pending",
    attempts: 0,
    nextAttemptAt: new Date(),
  }))

  await WebhookDelivery.insertMany(deliveries)

  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_APP_URL) {
    fetch(`${process.env.NEXT_PUBLIC_APP_URL}/api/webhooks/outbound`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": process.env.CRON_SECRET || "dev_secret",
      },
    }).catch(err => console.error("Failed to trigger webhook runner:", err))
  }
}

export async function processDeliveries() {
  await connectDB()

  const now = new Date()

  const deliveries = await WebhookDelivery.find({
    status: "pending",
    nextAttemptAt: { $lte: now },
    attempts: { $lt: MAX_ATTEMPTS },
  })
    .populate("endpointId")
    .limit(50)

  for (const delivery of deliveries) {
    if (!delivery.endpointId || !delivery.endpointId.isActive) {
      delivery.status = "failed"
      delivery.error = "Endpoint disabled or deleted"
      await delivery.save()
      continue
    }

    delivery.attempts += 1
    const endpoint = delivery.endpointId

    try {
      const payloadString = JSON.stringify(delivery.payload)
      const timestamp = Math.floor(Date.now() / 1000).toString()
      const signatureHeader = buildSignatureHeader(delivery.eventId, timestamp, payloadString, endpoint.secret)

      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 10000)

      const response = await fetch(endpoint.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-WorkPlanner-Signature": signatureHeader,
          "X-WorkPlanner-Event-Id": delivery.eventId,
          "X-WorkPlanner-Timestamp": timestamp,
          "User-Agent": "WorkPlanner-Webhooks/1.0",
        },
        body: payloadString,
        signal: controller.signal,
      })

      clearTimeout(timeoutId)

      delivery.statusCode = response.status

      if (response.ok) {
        delivery.status = "success"
      } else {
        throw new Error(`HTTP Error: ${response.status}`)
      }
    } catch (error: any) {
      delivery.error = error.message || "Unknown network error"

      if (delivery.attempts >= MAX_ATTEMPTS) {
        delivery.status = "failed"
      } else {
        const delayMs =
          RETRY_DELAYS_MS[delivery.attempts] ?? RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1]
        delivery.nextAttemptAt = new Date(Date.now() + delayMs)
      }
    }

    await delivery.save()
  }

  return deliveries.length
}
