import { v2 as cloudinary } from "cloudinary"

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME ?? "",
  api_key: process.env.CLOUDINARY_API_KEY ?? "",
  api_secret: process.env.CLOUDINARY_API_SECRET ?? "",
})

export async function uploadImage(
  file: Buffer,
  folder: string,
  options?: { transformation?: Record<string, unknown> },
): Promise<{ url: string; thumbUrl: string; publicId: string }> {
  const result = await new Promise<CloudinaryUploadResult>((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        format: "jpg",
        quality: "auto:good",
        ...options,
      },
      (error, result) => {
        if (error) reject(error)
        else resolve(result as CloudinaryUploadResult)
      },
    )
    uploadStream.end(file)
  })

  return {
    url: result.secure_url,
    thumbUrl: cloudinary.url(result.public_id, {
      width: 300,
      crop: "limit",
      format: "jpg",
      quality: "auto:good",
    }),
    publicId: result.public_id,
  }
}

export async function deleteImage(publicId: string): Promise<void> {
  await cloudinary.uploader.destroy(publicId)
}

interface CloudinaryUploadResult {
  secure_url: string
  public_id: string
}