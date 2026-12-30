import { describe, it, expect, vi } from "vitest"
import { AppError, errorResponse } from "@/lib/http-errors"

describe("HTTP errors", () => {
  it("renders an AppError with its status and message", async () => {
    const response = errorResponse(new AppError(409, "Conflito", "DUPLICATE"), "Falhou")

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: "Conflito" })
  })

  it("hides unknown errors behind a 500 fallback", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const response = errorResponse(new Error("database down"), "Falha interna")

    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: "Falha interna" })
    consoleSpy.mockRestore()
  })
})