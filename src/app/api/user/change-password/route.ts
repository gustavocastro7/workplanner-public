import { auth } from "@/lib/auth"
import { connectDB } from "@/lib/db"
import User from "@/models/User"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

const MIN_PASSWORD_LENGTH = 8

// FR-023: authenticated password change, requires the current password.
export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    await connectDB()

    const { currentPassword, newPassword } = await request.json()
    if (!currentPassword || !newPassword) {
      return NextResponse.json({ error: "currentPassword and newPassword are required" }, { status: 400 })
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json({ error: `newPassword must be at least ${MIN_PASSWORD_LENGTH} characters` }, { status: 400 })
    }

    const user = await User.findById(session.user.id).select("+password")
    if (!user || !user.password) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    const isValid = await user.comparePassword(currentPassword)
    if (!isValid) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 })
    }

    user.password = newPassword
    await user.save()

    // D-012: no password material is recorded, only that a change happened.
    await logAction({
      tenantId: session.user.activeTenant,
      userId: user._id,
      action: "password_changed",
      entity: "User",
      entityId: user._id,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error changing password:", error)
    return NextResponse.json({ error: "Failed to change password" }, { status: 500 })
  }
}
