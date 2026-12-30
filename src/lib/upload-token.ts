import { sign, verify } from "jsonwebtoken"

interface UploadTokenPayload {
  tenantId: string
  serviceFactId: string
  providerId: string
  exp: number
  iat: number
  type: "photo_upload"
}

const TOKEN_TYPE = "photo_upload" as const

function signUploadToken(
  payload: Omit<UploadTokenPayload, "iat" | "exp" | "type">,
  expiryDays: number = 7,
): string {
  const exp = Math.floor(Date.now() / 1000) + expiryDays * 24 * 60 * 60

  return sign(
    {
      ...payload,
      iat: Math.floor(Date.now() / 1000),
      exp,
      type: TOKEN_TYPE,
    },
    process.env.AUTH_SECRET!,
    {
      algorithm: "HS256",
    },
  )
}

function verifyUploadToken(token: string): UploadTokenPayload | null {
  try {
    const decoded = verify(token, process.env.AUTH_SECRET!, {
      algorithms: ["HS256"],
    }) as unknown

    if (
      typeof decoded !== "object" ||
      decoded === null ||
      !("tenantId" in decoded) ||
      !("serviceFactId" in decoded) ||
      !("providerId" in decoded) ||
      (decoded as any).type !== TOKEN_TYPE
    ) {
      return null
    }

    return decoded as UploadTokenPayload
  } catch {
    return null
  }
}

export { signUploadToken, verifyUploadToken }
