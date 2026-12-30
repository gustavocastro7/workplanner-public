import { describe, it, expect, beforeEach } from "vitest"
import { checkLimit, resetLimit, RATE_LIMIT_DEFAULT } from "@/lib/rate-limit"

describe("rate-limit", () => {
  const testKey = "test-key-" + Date.now()

  beforeEach(() => {
    resetLimit(testKey)
  })

  it("allows requests up to the limit", () => {
    for (let i = 0; i < RATE_LIMIT_DEFAULT; i++) {
      const result = checkLimit(testKey)
      expect(result.allowed).toBe(true)
      expect(result.remaining).toBe(RATE_LIMIT_DEFAULT - 1 - i)
    }
  })

  it("blocks at limit + 1", () => {
    for (let i = 0; i < RATE_LIMIT_DEFAULT; i++) {
      checkLimit(testKey)
    }
    const result = checkLimit(testKey)
    expect(result.allowed).toBe(false)
    expect(result.remaining).toBe(0)
  })

  it("returns correct limit value", () => {
    const result = checkLimit(testKey)
    expect(result.limit).toBe(RATE_LIMIT_DEFAULT)
  })

  it("returns resetAt in the future", () => {
    const result = checkLimit(testKey)
    expect(result.resetAt).toBeGreaterThan(Date.now() - 1000)
  })

  it("different keys are independent", () => {
    const keyA = "key-a-" + Date.now()
    const keyB = "key-b-" + Date.now()

    for (let i = 0; i < RATE_LIMIT_DEFAULT; i++) {
      checkLimit(keyA)
    }

    const resultA = checkLimit(keyA)
    const resultB = checkLimit(keyB)

    expect(resultA.allowed).toBe(false)
    expect(resultB.allowed).toBe(true)

    resetLimit(keyA)
    resetLimit(keyB)
  })

  it("resetLimit clears the counter", () => {
    for (let i = 0; i < RATE_LIMIT_DEFAULT; i++) {
      checkLimit(testKey)
    }

    expect(checkLimit(testKey).allowed).toBe(false)

    resetLimit(testKey)

    expect(checkLimit(testKey).allowed).toBe(true)
  })

  it("respects custom limit", () => {
    const customKey = "custom-" + Date.now()
    const customLimit = 5

    for (let i = 0; i < customLimit; i++) {
      const result = checkLimit(customKey, customLimit)
      expect(result.allowed).toBe(true)
    }

    const result = checkLimit(customKey, customLimit)
    expect(result.allowed).toBe(false)

    resetLimit(customKey)
  })

  it("respects custom window", () => {
    const windowKey = "window-" + Date.now()
    const shortWindow = 100

    const result = checkLimit(windowKey, RATE_LIMIT_DEFAULT, shortWindow)
    expect(result.allowed).toBe(true)
    expect(result.resetAt).toBeLessThanOrEqual(Date.now() + shortWindow + 10)

    resetLimit(windowKey)
  })
})
