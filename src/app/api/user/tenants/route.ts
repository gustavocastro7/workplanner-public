import { auth } from "@/lib/auth"
import { connectDB } from "@/lib/db"
import Tenant from "@/models/Tenant"
import { NextResponse } from "next/server"

// FR-033/FR-034: lists every tenant/role pair the current user belongs to,
// for the workspace switcher (providers and location owners span multiple
// tenants; company admins normally have exactly one).
export async function GET() {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  await connectDB()

  const roles = session.user.roles ?? []
  const tenantIds = roles.map((r) => r.tenantId)
  const tenants = await Tenant.find({ _id: { $in: tenantIds } })
    .select("name")
    .lean()
  const nameById = new Map(tenants.map((t) => [t._id.toString(), t.name]))

  return NextResponse.json({
    workspaces: roles.map((r) => ({ tenantId: r.tenantId, role: r.role, name: nameById.get(r.tenantId) || r.tenantId })),
    activeTenant: session.user.activeTenant,
  })
}
