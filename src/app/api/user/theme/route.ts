import { auth } from "@/lib/auth"
import { connectDB } from "@/lib/db"
import User from "@/models/User"
import { NextRequest, NextResponse } from "next/server"

const VALID_THEMES = ["pastel", "blue", "carbon"]

// Persists the chosen visual identity; the client then calls
// useSession().update({ theme }) so the JWT reflects it immediately.
export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { theme } = await request.json()
  if (!VALID_THEMES.includes(theme)) {
    return NextResponse.json({ error: "Invalid theme" }, { status: 400 })
  }

  await connectDB()
  await User.findByIdAndUpdate(session.user.id, { themePreference: theme })

  return NextResponse.json({ theme })
}
