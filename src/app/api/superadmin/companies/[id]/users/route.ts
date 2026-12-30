import { NextRequest } from "next/server"
import { withSuperAdmin } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Tenant from "@/models/Tenant"
import User from "@/models/User"
import { logAction } from "@/lib/audit"
import { createInviteToken, sendInviteEmail } from "@/lib/invitations"
import { NextResponse } from "next/server"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withSuperAdmin(request, async (req, superadmin) => {
    await connectDB()
    const { id: tenantId } = await params
    const tenant = await Tenant.findById(tenantId)
    if (!tenant) {
      return NextResponse.json({ error: "Empresa não encontrada" }, { status: 404 })
    }

    const users = await User.find({ "tenants.tenantId": tenantId })
      .select("name email isActive activeTenant createdAt")
      .lean()

    const tenantName = tenant.name

    const usersWithMembership = users.map((user: any) => ({
      ...user,
      membership: {
        tenantName,
        role: user.tenants?.[0]?.role,
        status: user.tenants?.[0]?.status,
      },
    }))

    return NextResponse.json({ users: usersWithMembership })
  })
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return withSuperAdmin(request, async (req, superadmin) => {
    await connectDB()
    const { id: tenantId } = await params
    const tenant = await Tenant.findById(tenantId)
    if (!tenant) {
      return NextResponse.json({ error: "Empresa não encontrada" }, { status: 404 })
    }

    const body = await request.json()
    const { email, role } = body

    if (!email || !role) {
      return NextResponse.json({ error: "E-mail e papel são obrigatórios" }, { status: 400 })
    }

    const existing = await User.findOne({ email })
    if (existing) {
      if (!existing.isActive) {
        return NextResponse.json({ error: "Esta conta está desativada. Reative a conta antes de vinculá-la." }, { status: 409 })
      }
      const duplicate = existing.tenants.some((m: any) => m.tenantId?.toString() === tenantId)
      if (duplicate) {
        return NextResponse.json({ error: "Este usuário já pertence à empresa" }, { status: 409 })
      }

      const invited = !existing.password
      const now = new Date()

      let inviteTokenHash: string | undefined = undefined
      let inviteExpiresAt: Date | undefined = undefined

      if (invited) {
        const invite = createInviteToken(now)
        inviteTokenHash = invite.hash
        inviteExpiresAt = invite.expiresAt
      }

      const membership: any = invited
        ? { tenantId, role, status: "invited", invitedAt: now, inviteTokenHash, inviteExpiresAt }
        : { tenantId, role, status: "active", joinedAt: now }

      existing.tenants.push(membership)
      if (!existing.activeTenant) existing.activeTenant = tenantId
      await existing.save()

      await logAction({
        tenantId,
        userId: superadmin.id,
        action: invited ? "invite_sent" : "membership_updated",
        entity: "User",
        entityId: existing._id,
        newData: { email, role, status: membership.status },
      })

      return NextResponse.json({ user: { ...existing, membership }, membership, invited, emailSent: true }, { status: 201 })
    }

    const displayName = email.split("@")[0] || "Usuário"
    const now = new Date()

    const invite = createInviteToken(now)
    const inviteTokenHash = invite.hash
    const inviteExpiresAt = invite.expiresAt

    const membership: any = {
      tenantId,
      role,
      status: "invited",
      invitedAt: now,
      inviteTokenHash,
      inviteExpiresAt,
    }

    const newUser = await new User({
      name: displayName,
      email,
      isActive: true,
      tenants: [membership],
      activeTenant: tenantId,
    }).save()

    await sendInviteEmail({
      user: { name: displayName, email },
      tenant: { _id: tenantId, name: tenant.name },
      token: invite.token,
      role,
      appBaseUrl: req.headers.get("origin") ?? "http://localhost:3000",
    })

    await logAction({
      tenantId,
      userId: superadmin.id,
      action: "invite_sent",
      entity: "User",
      entityId: newUser._id,
      newData: { email, role, status: "invited" },
    })

    return NextResponse.json({ user: { ...newUser, membership }, membership, invited: true, emailSent: false }, { status: 201 })
  })
}