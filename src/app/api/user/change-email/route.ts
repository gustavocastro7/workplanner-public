import { auth } from "@/lib/auth"
import { connectDB } from "@/lib/db"
import User from "@/models/User"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Self-service email change, mirrors FR-023's password change: requires the
// current password, no separate confirmation link to the new address.
export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { newEmail, currentPassword } = await request.json()
    if (!newEmail || !currentPassword) {
      return NextResponse.json({ error: "newEmail and currentPassword are required" }, { status: 400 })
    }

    const normalizedEmail = String(newEmail).trim().toLowerCase()
    if (!EMAIL_RE.test(normalizedEmail)) {
      return NextResponse.json({ error: "newEmail must be a valid email address" }, { status: 400 })
    }

    await connectDB()

    const user = await User.findById(session.user.id).select("+password")
    if (!user || !user.password) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    const isValid = await user.comparePassword(currentPassword)
    if (!isValid) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 })
    }

    if (normalizedEmail !== user.email) {
      const existing = await User.findOne({ email: normalizedEmail })
      if (existing) {
        return NextResponse.json({ error: "This email is already in use" }, { status: 400 })
      }
    }

    const oldEmail = user.email
    user.email = normalizedEmail
    await user.save()

    await logAction({
      tenantId: session.user.activeTenant,
      userId: user._id,
      action: "email_changed",
      entity: "User",
      entityId: user._id,
      oldData: { email: oldEmail },
      newData: { email: normalizedEmail },
    })

    return NextResponse.json({ success: true, email: normalizedEmail })
  } catch (error) {
    console.error("Error changing email:", error)
    return NextResponse.json({ error: "Failed to change email" }, { status: 500 })
  }
}
