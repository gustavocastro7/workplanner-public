import { auth } from "@/lib/auth"
import { connectDB } from "@/lib/db"
import User from "@/models/User"
import { NextRequest, NextResponse } from "next/server"

// FR-033/FR-034: persists the chosen workspace; the client then calls
// useSession().update({ activeTenant }) so the JWT reflects it immediately.
export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { tenantId } = await request.json()
  const hasAccess = session.user.roles?.some((r) => r.tenantId === tenantId)
  if (!hasAccess) {
    return NextResponse.json({ error: "You do not belong to this workspace" }, { status: 403 })
  }

  await connectDB()
  await User.findByIdAndUpdate(session.user.id, { activeTenant: tenantId })

  return NextResponse.json({ activeTenant: tenantId })
}
