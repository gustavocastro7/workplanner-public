import { connectDB } from "@/lib/db"
import { resetPassword } from "@/lib/password-reset"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

const MIN_PASSWORD_LENGTH = 8

// FR-023: consumes a single-use reset token from the emailed link.
export async function POST(request: NextRequest) {
  try {
    await connectDB()

    const { token, newPassword } = await request.json()
    if (!token || !newPassword) {
      return NextResponse.json({ error: "token and newPassword are required" }, { status: 400 })
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json({ error: `newPassword must be at least ${MIN_PASSWORD_LENGTH} characters` }, { status: 400 })
    }

    const result = await resetPassword(token, newPassword)
    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: 400 })
    }

    // D-012: an account-level event — the caller holds only a token and is not
    // in a workspace, so this entry carries no tenant.
    await logAction({
      userId: result.userId,
      action: "password_reset",
      entity: "User",
      entityId: result.userId,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error resetting password:", error)
    return NextResponse.json({ error: "Failed to reset password" }, { status: 500 })
  }
}
