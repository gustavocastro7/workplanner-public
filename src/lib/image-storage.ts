import { uploadImage as uploadToCloudinary, deleteImage as deleteFromCloudinary } from "./cloudinary"
import { uploadImage as uploadToCloudflare, deleteImage as deleteFromCloudflare } from "./cloudflare-images"

export interface ImageStorage {
  upload(buffer: Buffer, folder: string): Promise<{ url: string; thumbUrl: string; publicId: string }>
  delete(publicId: string): Promise<void>
  getProvider(): "cloudinary" | "cloudflare-images" | "r2"
}

export class CloudinaryStorage implements ImageStorage {
  async upload(buffer: Buffer, folder: string): Promise<{ url: string; thumbUrl: string; publicId: string }> {
    return uploadToCloudinary(buffer, folder)
  }

  async delete(publicId: string): Promise<void> {
    await deleteFromCloudinary(publicId)
  }

  getProvider(): "cloudinary" {
    return "cloudinary"
  }
}

export class CloudflareImagesStorage implements ImageStorage {
  async upload(buffer: Buffer, folder: string): Promise<{ url: string; thumbUrl: string; publicId: string }> {
    return uploadToCloudflare(buffer, folder)
  }

  async delete(publicId: string): Promise<void> {
    await deleteFromCloudflare(publicId)
  }

  getProvider(): "cloudflare-images" {
    return "cloudflare-images"
  }
}

export function getStorageProvider(): ImageStorage {
  const provider = process.env.IMAGE_STORAGE_PROVIDER || "cloudinary"
  switch (provider) {
    case "cloudflare-images":
      return new CloudflareImagesStorage()
    case "r2":
      throw new Error("R2 storage not yet implemented")
    default:
      return new CloudinaryStorage()
  }
}