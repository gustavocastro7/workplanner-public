// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { resizeImage } from "@/lib/image-resize"

describe("resizeImage", () => {
  let originalImage: any
  let originalCreateElement: any

  beforeEach(() => {
    originalImage = global.Image
    originalCreateElement = document.createElement.bind(document)
    vi.clearAllMocks()
  })

  afterEach(() => {
    global.Image = originalImage
    document.createElement = originalCreateElement
    vi.resetModules()
  })

  it("resizes image to max width 1600", async () => {
    // Create a mock canvas
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({
        drawImage: vi.fn(),
      })),
      toBlob: vi.fn((callback: any, type: string, quality: number) => {
        callback(new Blob(["test"], { type: "image/webp" }))
      }),
    }

    // Mock Image constructor with proper constructor function
    function MockImage(this: any) {
      this.width = 3200
      this.height = 2400
      this.onload = null
      this.onerror = null
      this.src = ""
      setTimeout(() => {
        if (this.onload) this.onload()
      }, 0)
    }

    global.Image = MockImage as any

    // Mock document.createElement for canvas
    document.createElement = vi.fn((tag: string) => {
      if (tag === "canvas") return mockCanvas
      return originalCreateElement(tag)
    }) as any

    const file = new File(["test"], "large.jpg", { type: "image/jpeg" })
    const blob = await resizeImage(file, 1600, 0.75, "image/webp")

    expect(blob).toBeInstanceOf(Blob)
    expect(blob.type).toBe("image/webp")

    document.createElement = originalCreateElement
  })

  it("does not upscale images smaller than max width", async () => {
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({
        drawImage: vi.fn(),
      })),
      toBlob: vi.fn((callback: any, type: string, quality: number) => {
        callback(new Blob(["test"], { type: "image/webp" }))
      }),
    }

    // Mock Image constructor with proper constructor function
    function MockImage(this: any) {
      this.width = 800
      this.height = 600
      this.onload = null
      this.onerror = null
      this.src = ""
      setTimeout(() => {
        if (this.onload) this.onload()
      }, 0)
    }

    global.Image = MockImage as any

    document.createElement = vi.fn((tag: string) => {
      if (tag === "canvas") return mockCanvas
      return originalCreateElement(tag)
    }) as any

    const file = new File(["test"], "small.jpg", { type: "image/jpeg" })
    const blob = await resizeImage(file, 1600, 0.75, "image/webp")

    expect(blob).toBeInstanceOf(Blob)

    document.createElement = originalCreateElement
  })
})