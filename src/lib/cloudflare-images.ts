const CLOUDFLARE_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID ?? ""
const CLOUDFLARE_API_TOKEN = process.env.CLOUDFLARE_API_TOKEN ?? ""
const BASE_URL = `https://api.cloudflare.com/client/v4/accounts/${CLOUDFLARE_ACCOUNT_ID}/images/v1`

interface CloudflareUploadResponse {
  result: {
    id: string
    variants: string[]
  }
  success: boolean
  errors?: Array<{ message: string }>
}

interface CloudflareDeleteResponse {
  success: boolean
  errors?: Array<{ message: string }>
}

export async function uploadImage(
  buffer: Buffer,
  folder: string,
): Promise<{ url: string; thumbUrl: string; publicId: string }> {
  if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_API_TOKEN) {
    throw new Error("Cloudflare Images credentials not configured")
  }

  const formData = new FormData()
  const uint8Array = new Uint8Array(buffer)
  const blob = new Blob([uint8Array], { type: "image/jpeg" })
  formData.append("file", blob)
  formData.append("requireSignedURLs", "false")
  if (folder) {
    formData.append("metadata", JSON.stringify({ folder }))
  }

  const response = await fetch(BASE_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}`,
    },
    body: formData,
  })

  const data: CloudflareUploadResponse = await response.json()

  if (!response.ok || !data.success) {
    const errorMessage = data.errors?.[0]?.message || "Cloudflare Images upload failed"
    throw new Error(errorMessage)
  }

  // Cloudflare Images returns variants - first is typically the original, we can use a variant for thumbnail
  const variants = data.result.variants
  const url = variants[0] || `https://imagedelivery.net/${data.result.id}/public`
  // Use a thumbnail variant if available, otherwise use the main URL with transformation params
  const thumbUrl = variants[1] || `${url}?width=300&height=300&fit=scale-down`

  return {
    url,
    thumbUrl,
    publicId: data.result.id,
  }
}

export async function deleteImage(publicId: string): Promise<void> {
  if (!CLOUDFLARE_ACCOUNT_ID || !CLOUDFLARE_API_TOKEN) {
    throw new Error("Cloudflare Images credentials not configured")
  }

  const response = await fetch(`${BASE_URL}/${publicId}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${CLOUDFLARE_API_TOKEN}`,
    },
  })

  const data: CloudflareDeleteResponse = await response.json()

  if (!response.ok || !data.success) {
    const errorMessage = data.errors?.[0]?.message || "Cloudflare Images delete failed"
    throw new Error(errorMessage)
  }
}