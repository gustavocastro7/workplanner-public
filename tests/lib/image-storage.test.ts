import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"

// Mock cloudinary before importing
vi.mock("cloudinary", () => ({
  v2: {
    config: vi.fn(),
    uploader: {
      upload_stream: vi.fn((options, callback) => {
        callback(null, { secure_url: "https://cloudinary.com/test.jpg", public_id: "test/public_id" })
        return { end: vi.fn() }
      }),
      destroy: vi.fn().mockResolvedValue({ result: "ok" }),
    },
    url: vi.fn().mockReturnValue("https://cloudinary.com/thumb_test.jpg"),
  },
}))

// Mock fetch for Cloudflare Images
global.fetch = vi.fn()

describe("image-storage interface", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    process.env.IMAGE_STORAGE_PROVIDER = "cloudinary"
    process.env.CLOUDINARY_CLOUD_NAME = "test"
    process.env.CLOUDINARY_API_KEY = "test"
    process.env.CLOUDINARY_API_SECRET = "test"
    process.env.CLOUDFLARE_ACCOUNT_ID = "test-account"
    process.env.CLOUDFLARE_API_TOKEN = "test-token"
  })

  afterEach(() => {
    vi.resetModules()
  })

  it("accepts CloudflareImagesStorage implementation", async () => {
    const { CloudflareImagesStorage } = await import("@/lib/image-storage")
    const storage = new CloudflareImagesStorage()
    expect(storage).toHaveProperty("upload")
    expect(storage).toHaveProperty("delete")
    expect(storage).toHaveProperty("getProvider")
    expect(storage.getProvider()).toBe("cloudflare-images")
  })

  it("accepts CloudinaryStorage implementation", async () => {
    const { CloudinaryStorage } = await import("@/lib/image-storage")
    const storage = new CloudinaryStorage()
    expect(storage).toHaveProperty("upload")
    expect(storage).toHaveProperty("delete")
    expect(storage).toHaveProperty("getProvider")
    expect(storage.getProvider()).toBe("cloudinary")
  })

  it("getStorageProvider returns CloudinaryStorage by default", async () => {
    const { getStorageProvider } = await import("@/lib/image-storage")
    const storage = getStorageProvider()
    expect(storage.getProvider()).toBe("cloudinary")
  })

  it("getStorageProvider returns CloudflareImagesStorage when env var set", async () => {
    process.env.IMAGE_STORAGE_PROVIDER = "cloudflare-images"
    vi.resetModules()
    const { getStorageProvider } = await import("@/lib/image-storage")
    const storage = getStorageProvider()
    expect(storage.getProvider()).toBe("cloudflare-images")
  })

  it("getStorageProvider throws for R2 (not implemented)", async () => {
    process.env.IMAGE_STORAGE_PROVIDER = "r2"
    vi.resetModules()
    const { getStorageProvider } = await import("@/lib/image-storage")
    expect(() => getStorageProvider()).toThrow("R2 storage not yet implemented")
  })
})

describe("CloudflareImagesStorage upload", () => {
  it("uploads image to Cloudflare Images and returns url, thumbUrl, publicId", async () => {
    const mockResponse = {
      result: {
        id: "cf-image-id",
        variants: ["https://imagedelivery.net/test/variant1", "https://imagedelivery.net/test/variant2"],
      },
      success: true,
    }

    ;(global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve(mockResponse),
    })

    const { CloudflareImagesStorage } = await import("@/lib/image-storage")
    const storage = new CloudflareImagesStorage()
    const buffer = Buffer.from("fake-image-data")
    const result = await storage.upload(buffer, "test-folder")

    expect(result).toHaveProperty("url")
    expect(result).toHaveProperty("thumbUrl")
    expect(result).toHaveProperty("publicId")
    expect(result.publicId).toBe("cf-image-id")
    expect(global.fetch).toHaveBeenCalledWith(
      "https://api.cloudflare.com/client/v4/accounts/test-account/images/v1",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer test-token",
        }),
      })
    )
  })

  it("throws on upload failure", async () => {
    ;(global.fetch as any).mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ errors: [{ message: "Upload failed" }] }),
    })

    const { CloudflareImagesStorage } = await import("@/lib/image-storage")
    const storage = new CloudflareImagesStorage()
    const buffer = Buffer.from("fake-image-data")

    await expect(storage.upload(buffer, "test-folder")).rejects.toThrow("Upload failed")
  })
})

describe("CloudflareImagesStorage delete", () => {
  it("deletes image from Cloudflare Images", async () => {
    ;(global.fetch as any).mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ success: true }),
    })

    const { CloudflareImagesStorage } = await import("@/lib/image-storage")
    const storage = new CloudflareImagesStorage()
    await storage.delete("cf-image-id")

    expect(global.fetch).toHaveBeenCalledWith(
      "https://api.cloudflare.com/client/v4/accounts/test-account/images/v1/cf-image-id",
      expect.objectContaining({
        method: "DELETE",
        headers: expect.objectContaining({
          Authorization: "Bearer test-token",
        }),
      })
    )
  })

  it("throws on delete failure", async () => {
    ;(global.fetch as any).mockResolvedValueOnce({
      ok: false,
      json: () => Promise.resolve({ errors: [{ message: "Delete failed" }] }),
    })

    const { CloudflareImagesStorage } = await import("@/lib/image-storage")
    const storage = new CloudflareImagesStorage()

    await expect(storage.delete("cf-image-id")).rejects.toThrow("Delete failed")
  })
})