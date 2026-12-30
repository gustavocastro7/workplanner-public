// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react"
import { BulkUploader } from "@/components/bulk-uploader"

// Mock the image-resize module for BulkUploader tests
vi.mock("@/lib/image-resize", () => ({
  resizeImage: vi.fn(),
}))

// Mock useToast
const mockToast = vi.fn()
vi.mock("@/components/ui/use-toast", () => ({
  useToast: () => ({
    toast: mockToast,
  }),
}))

// Mock fetch for Cloudflare uploads
global.fetch = vi.fn()

describe("BulkUploader", () => {
  const mockToken = "test-token-123"
  const mockAccountId = "test-account-id"
  const mockHandler = vi.fn()
  const mockProgress = vi.fn()

  beforeEach(async () => {
    vi.clearAllMocks()
    mockToast.mockClear()
    ;(global.fetch as any).mockResolvedValue({
      ok: true,
      json: async () => ({
        result: {
          variants: ["https://example.com/image.webp"],
          thumbnail: "https://example.com/thumb.webp",
        },
      }),
    })
    // Reset resizeImage mock for each test
    const { resizeImage } = await import("@/lib/image-resize")
    ;(resizeImage as any).mockResolvedValue(new Blob(["test"], { type: "image/webp" }))
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  it("renders file input and button", () => {
    render(<BulkUploader token={mockToken} accountId={mockAccountId} onUploadComplete={mockHandler} onProgress={mockProgress} />)

    expect(screen.getByText("Selecione fotos para enviar")).toBeInTheDocument()
    expect(screen.getByText("Até 100 fotos, cada uma até 5MB")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /escolher fotos/i })).toBeInTheDocument()
  })

  it("handles multiple file selection", async () => {
    const { resizeImage } = await import("@/lib/image-resize")
    render(<BulkUploader token={mockToken} accountId={mockAccountId} onUploadComplete={mockHandler} onProgress={mockProgress} />)

    const file1 = new File(["test1"], "photo1.jpg", { type: "image/jpeg" })
    const file2 = new File(["test2"], "photo2.jpg", { type: "image/jpeg" })

    const fileInput = screen.getByTestId("file-input")
    fireEvent.change(fileInput, { target: { files: [file1, file2] } })

    await waitFor(() => {
      expect(resizeImage).toHaveBeenCalledTimes(2)
    })
  })

  it("resizes images before upload with correct parameters", async () => {
    const { resizeImage } = await import("@/lib/image-resize")
    render(<BulkUploader token={mockToken} accountId={mockAccountId} onUploadComplete={mockHandler} onProgress={mockProgress} />)

    const file = new File(["test"], "photo.jpg", { type: "image/jpeg" })
    const fileInput = screen.getByTestId("file-input")

    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(resizeImage).toHaveBeenCalledWith(file, 1600, 0.75, "image/webp")
    })
  })

  it("uploads files in chunks of 5", async () => {
    render(<BulkUploader token={mockToken} accountId={mockAccountId} onUploadComplete={mockHandler} onProgress={mockProgress} />)

    const files = Array.from({ length: 12 }, (_, i) => new File([`test${i}`], `photo${i}.jpg`, { type: "image/jpeg" }))
    const fileInput = screen.getByTestId("file-input")

    fireEvent.change(fileInput, { target: { files } })

    // Wait for all uploads to complete
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledTimes(12)
    }, { timeout: 10000 })

    // Verify onUploadComplete was called with uploaded photos
    await waitFor(() => {
      expect(mockHandler).toHaveBeenCalled()
    })
  })

  it("shows progress during upload", async () => {
    render(<BulkUploader token={mockToken} accountId={mockAccountId} onUploadComplete={mockHandler} onProgress={mockProgress} />)

    const file = new File(["test"], "photo.jpg", { type: "image/jpeg" })
    const fileInput = screen.getByTestId("file-input")

    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(screen.getByText(/enviando:/i)).toBeInTheDocument()
    })

    await waitFor(() => {
      expect(screen.getByText(/concluído:/i)).toBeInTheDocument()
    })
  })

  it("calls onProgress callback during upload", async () => {
    render(<BulkUploader token={mockToken} accountId={mockAccountId} onUploadComplete={mockHandler} onProgress={mockProgress} />)

    const file = new File(["test"], "photo.jpg", { type: "image/jpeg" })
    const fileInput = screen.getByTestId("file-input")

    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(mockProgress).toHaveBeenCalledWith(
        expect.objectContaining({
          uploaded: expect.any(Number),
          total: 1,
          currentFile: "photo.jpg",
        })
      )
    })
  })

  it("shows error toast for files exceeding 100 limit", async () => {
    render(<BulkUploader token={mockToken} accountId={mockAccountId} onUploadComplete={mockHandler} onProgress={mockProgress} />)

    const files = Array.from({ length: 101 }, (_, i) => new File([`test${i}`], `photo${i}.jpg`, { type: "image/jpeg" }))
    const fileInput = screen.getByTestId("file-input")

    fireEvent.change(fileInput, { target: { files } })

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: "destructive",
          title: expect.stringContaining("100"),
        })
      )
    })
  })

  it("shows error toast for files exceeding 5MB", async () => {
    render(<BulkUploader token={mockToken} accountId={mockAccountId} onUploadComplete={mockHandler} onProgress={mockProgress} />)

    const largeFile = new File(["x".repeat(6 * 1024 * 1024)], "large.jpg", { type: "image/jpeg" })
    const fileInput = screen.getByTestId("file-input")

    fireEvent.change(fileInput, { target: { files: [largeFile] } })

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: "destructive",
          title: expect.stringContaining("muito grande"),
        })
      )
    })
  })

  it("displays uploaded thumbnails on success", async () => {
    render(<BulkUploader token={mockToken} accountId={mockAccountId} onUploadComplete={mockHandler} onProgress={mockProgress} />)

    const files = [
      new File(["test1"], "photo1.jpg", { type: "image/jpeg" }),
      new File(["test2"], "photo2.jpg", { type: "image/jpeg" }),
    ]
    const fileInput = screen.getByTestId("file-input")

    fireEvent.change(fileInput, { target: { files } })

    await waitFor(() => {
      expect(screen.getByText(/enviadas com sucesso/i)).toBeInTheDocument()
    })

    await waitFor(() => {
      const images = screen.getAllByAltText(/photo\d\.jpg/)
      expect(images.length).toBe(2)
    })
  })

  it("handles upload errors gracefully", async () => {
    ;(global.fetch as any).mockResolvedValueOnce({
      ok: false,
      json: async () => ({ errors: [{ message: "Upload failed" }] }),
    })

    render(<BulkUploader token={mockToken} accountId={mockAccountId} onUploadComplete={mockHandler} onProgress={mockProgress} />)

    const file = new File(["test"], "photo.jpg", { type: "image/jpeg" })
    const fileInput = screen.getByTestId("file-input")

    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          variant: "destructive",
          title: expect.stringContaining("Erro"),
        })
      )
    })
  })

  it("disables file input during upload", async () => {
    render(<BulkUploader token={mockToken} accountId={mockAccountId} onUploadComplete={mockHandler} onProgress={mockProgress} />)

    const file = new File(["test"], "photo.jpg", { type: "image/jpeg" })
    const fileInput = screen.getByTestId("file-input")
    const button = screen.getByRole("button", { name: /escolher fotos/i })

    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(button).toBeDisabled()
    })
  })
})