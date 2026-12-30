export const FAKE_TENANT = { _id: "tenant-1", name: "Acme Co", subscriptionStatus: "active" }
export const FAKE_USER = { id: "user-1", email: "admin@acme.test", roles: [{ tenantId: "tenant-1", role: "admin" }] }

export function jsonRequest(url: string, body?: unknown, method = "POST") {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  }) as unknown as import("next/server").NextRequest
}
