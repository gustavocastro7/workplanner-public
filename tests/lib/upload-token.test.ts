import { describe, it, expect, vi } from "vitest"

// Set AUTH_SECRET before importing the module
vi.stubEnv("AUTH_SECRET", "test-secret-key-for-testing-only")

import { signUploadToken, verifyUploadToken } from "@/lib/upload-token"

describe("upload-token", () => {
  it("signs token with payload and returns string", () => {
    const token = signUploadToken({
      tenantId: "tenant123",
      serviceFactId: "fact456",
      providerId: "prov789",
    })
    expect(typeof token).toBe("string")
    expect(token.split(".")).toHaveLength(3) // JWT format
  })

  it("verifies valid token and returns payload", () => {
    const token = signUploadToken({ tenantId: "tenant123", serviceFactId: "fact456", providerId: "prov789" })
    const payload = verifyUploadToken(token)
    expect(payload?.tenantId).toBe("tenant123")
    expect(payload?.serviceFactId).toBe("fact456")
    expect(payload?.providerId).toBe("prov789")
  })

  it("rejects expired token", () => {
    // Create a token that expires immediately (negative expiry)
    const token = signUploadToken(
      { tenantId: "tenant123", serviceFactId: "fact456", providerId: "prov789" },
      -1 // Expired 1 day ago
    )
    const payload = verifyUploadToken(token)
    expect(payload).toBeNull()
  })

  it("rejects tampered token", () => {
    const token = signUploadToken({ tenantId: "tenant123", serviceFactId: "fact456", providerId: "prov789" })
    const tampered = token.substring(0, token.length - 2) + "qw"
    const payload = verifyUploadToken(tampered)
    expect(payload).toBeNull()
  })
})
