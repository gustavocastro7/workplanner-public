import { connectDB } from "@/lib/db"
import { requestPasswordReset } from "@/lib/password-reset"
import { NextRequest, NextResponse } from "next/server"

// FR-023: always returns success regardless of whether the email exists,
// to avoid leaking which emails have accounts.
export async function POST(request: NextRequest) {
  try {
    await connectDB()

    const { email } = await request.json()
    if (!email) {
      return NextResponse.json({ error: "email is required" }, { status: 400 })
    }

    const appBaseUrl = process.env.AUTH_URL || request.nextUrl.origin
    await requestPasswordReset(email, appBaseUrl)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error requesting password reset:", error)
    return NextResponse.json({ error: "Failed to request password reset" }, { status: 500 })
  }
}
