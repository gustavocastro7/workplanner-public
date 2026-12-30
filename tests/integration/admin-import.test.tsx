// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

// Mock the BulkUploader component
vi.mock("@/components/bulk-uploader", () => ({
  BulkUploader: ({ token, accountId, onUploadComplete, onProgress }: any) => (
    <div data-testid="bulk-uploader">
      <input
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => {
        const files = e.target.files || []
        const photos = Array.from(files).map((file: any) => ({
          url: `url-${file.name}`,
          thumbUrl: `thumb-${file.name}`,
          uploadedAt: new Date(),
          originalName: file.name,
        }))
        onUploadComplete?.(photos)
      }}
        data-testid="file-input"
      />
      <button onClick={() => {}} data-testid="select-button">Escolher fotos</button>
    </div>
  ),
}))

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter() {
    return { push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }
  },
  usePathname() {
    return "/admin/import-whatsapp"
  },
  useSearchParams() {
    return new URLSearchParams()
  },
}))

// Mock next-auth
vi.mock("next-auth/react", () => ({
  useSession() {
    return { data: null, status: "unauthenticated" }
  },
  signIn: vi.fn(),
  signOut: vi.fn(),
}))

import AdminImportPage from "@/app/admin/import-whatsapp/page"
import { autoGroupByDate } from "@/lib/photo-grouping"

describe("admin-import-whatsapp", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  it("displays drag-drop zone", async () => {
    const Page = await import("@/app/admin/import-whatsapp/page")
    render(<Page.default />)

    expect(screen.getByText(/arraste\s+as\s+fotos\s+para\s+c[aá]\s*ou\s+clique/i)).toBeInTheDocument()
  })

  it("handles file selection", async () => {
    const Page = await import("@/app/admin/import-whatsapp/page")
    const handleUpload = vi.fn()
    
    // We'll test the internal handleFiles function via the component
    render(<Page.default />)

    // Find the file input and simulate file selection
    const fileInput = screen.getByTestId("file-input")
    const file1 = new File(["test1"], "photo1.jpg", { type: "image/jpeg" })
    const file2 = new File(["test2"], "photo2.jpg", { type: "image/jpeg" })
    
    fireEvent.change(fileInput, { target: { files: [file1, file2] } })
    
    await waitFor(() => {
      expect(screen.getByText(/2\s+fotos\s+carregadas/i)).toBeInTheDocument()
    })
  })

  it("auto-groups photos by date", () => {
    const photos = [
      { name: "photo1.jpg", date: new Date("2026-10-26") },
      { name: "photo2.jpg", date: new Date("2026-10-26") },
      { name: "photo3.jpg", date: new Date("2026-10-27") },
    ]
    const groups = autoGroupByDate(photos)
    expect(groups.length).toBe(2)
    expect(groups[0].photos.length).toBe(2)
    expect(groups[1].photos.length).toBe(1)
  })
})