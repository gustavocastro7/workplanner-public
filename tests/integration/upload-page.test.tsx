// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
// Mock dependencies before importing the component
const mockVerifyUploadToken = vi.fn()

vi.mock("@/lib/upload-token", () => ({
  verifyUploadToken: (...args: unknown[]) => mockVerifyUploadToken(...args),
}))
vi.mock("@/lib/db", () => ({ connectDB: vi.fn() }))
vi.mock("next/navigation", () => ({
  useRouter() {
    return { push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }
  },
  usePathname() {
    return "/upload/test"
  },
  useSearchParams() {
    return new URLSearchParams()
  },
}))

beforeEach(() => {
  vi.clearAllMocks()
})

describe("Public Upload Page /upload/[token]", () => {
  it("shows error for invalid token", async () => {
    mockVerifyUploadToken.mockReturnValue(null)

    // Dynamic import after mocks are set up
    const { default: UploadPage } = await import("@/app/upload/[token]/page")

    render(<UploadPage params={Promise.resolve({ token: "badtoken" })} />)

    await waitFor(() => {
      expect(screen.getByText("Link inválido ou expirado")).toBeInTheDocument()
    })
  })

  it("renders appointment details for valid token", async () => {
    const mockPayload = { tenantId: "tenant123", serviceFactId: "fact456", providerId: "prov789" }
    mockVerifyUploadToken.mockReturnValue(mockPayload)

    const { default: UploadPage } = await import("@/app/upload/[token]/page")

    render(<UploadPage params={Promise.resolve({ token: "mock_token" })} />)

    await waitFor(() => {
      expect(screen.getByText("Upload de Fotos - Client tenant123")).toBeInTheDocument()
    })

    await waitFor(() => {
      expect(screen.getByText("Location fact456")).toBeInTheDocument()
    })
  })
})