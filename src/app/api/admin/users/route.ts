import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import {
  listTenantMemberships,
  getTenantMembership,
  updateMembership,
  removeMembership,
  resendInvitation,
  resetMemberPassword,
} from "@/lib/memberships"
import { NextRequest, NextResponse } from "next/server"

export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, _tenant, user) => {
    await connectDB()

    const { search, role, status, page = 1, limit = 20 } = Object.fromEntries(
      new URL(request.url).searchParams
    )

    const filters = { search: search ?? undefined, role: role ?? undefined, status: status ?? undefined, page: Number(page), limit: Number(limit) }

    const result = await listTenantMemberships(user.activeTenant ?? "", filters)

    return NextResponse.json(result)
  })
}

export async function POST(request: NextRequest) {
  return withTenantIsolation(request, async (req, _tenant, user) => {
    await connectDB()

    const body = await req.json()
    const { email, role } = body

    if (!email || !role) {
      return NextResponse.json({ error: "email and role are required" }, { status: 400 })
    }

    const validRoles: string[] = ["admin", "provider", "owner"]
    if (!validRoles.includes(role)) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 })
    }

    // The actor is the authenticated admin user
    const result = await updateMembership({
      tenantId: user.activeTenant as never,
      userId: user.id as never,
      actorId: user.id as never,
      isSelf: false,
      changes: { role: role as never },
    })

    return NextResponse.json(result)
  })
}