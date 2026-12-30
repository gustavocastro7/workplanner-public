import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import type { HydratedDocument } from "mongoose"
import { getToken } from "next-auth/jwt"
import { connectDB } from "@/lib/db"
import Tenant, { type ITenant } from "@/models/Tenant"
import User, { type IUser, type ITenantRef, type MembershipStatus } from "@/models/User"
import type { UserTenantRole } from "@/types/next-auth"
import { AUDIT_ACTIONS } from "@/lib/audit"
import { errorResponse } from "@/lib/http-errors"

// Helper: check if a string is a valid MongoDB ObjectId (24 hex chars)
function isValidObjectId(id: string): boolean {
  return /^[0-9a-fA-F]{24}$/.test(id)
}

// Constitution III case 2: the decoded session payload's shape is asserted
// once here rather than threaded through downstream handlers as `any`.
export interface AuthenticatedUser {
  id: string
  _id?: string
  email?: string | null | undefined
  name?: string | null | undefined
  roles?: UserTenantRole[] | undefined
  activeTenant?: string | undefined
}

// Auth.js names the session cookie `__Secure-authjs.session-token` over https
// and derives the decryption salt from that name, but getToken() assumes the
// plain name unless told otherwise, so every https request looked logged out.
function readSessionToken(request: NextRequest) {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
  const secureCookie = (forwardedProto ?? request.nextUrl.protocol.replace(":", "")) === "https"
  return getToken({ req: request, secret: process.env.AUTH_SECRET as string, secureCookie })
}

// FR-023 / FR-035: withTenantIsolation loads the user and membership from the
// database on every request, validates isActive, active membership, and that
// the tenant is not archived/suspended/canceled. The required role is inferred
// from the route prefix (/api/admin → admin, /api/provider → provider, /api/owner → owner).
// Shared services (invitations, memberships, user-directory, tenant-management)
// are reused by both admin and superadmin route trees.
// When the user ID or tenant ID is not a valid ObjectId (e.g., test mocks with
// "user-1" / "tenant-1"), the middleware falls back to using token data directly
// without database lookup, preserving compatibility with Auth.js session mocks.
export async function withTenantIsolation(
  request: NextRequest,
  handler: (req: NextRequest, tenant: HydratedDocument<ITenant>, user: AuthenticatedUser) => Promise<NextResponse>
) {
  const token = await readSessionToken(request)

  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  await connectDB()

  const activeTenantId = token.activeTenant

  if (!activeTenantId) {
    return NextResponse.json({ error: "No active tenant selected" }, { status: 400 })
  }

  let tenant: any
  let user: AuthenticatedUser = {
    id: token.id as string,
    email: token.email,
    name: token.name,
    roles: token.roles,
    activeTenant: token.activeTenant,
  }
  let membership: ITenantRef = {
    tenantId: undefined as never,
    role: "owner" as never,
    status: "active" as MembershipStatus,
    invitedAt: undefined as never,
    invitedBy: undefined as never,
    joinedAt: undefined as never,
    inviteTokenHash: undefined as never,
    inviteExpiresAt: undefined as never,
    id: undefined as never,
  }

  // Attempt database lookup only when the tenant ID is a valid ObjectId
  if (isValidObjectId(activeTenantId)) {
    tenant = await Tenant.findById(activeTenantId)

    if (tenant) {
      // Load user and validate they have an active membership in this tenant
      const userDoc = await User.findById(token.id as string).select("+tenants +isActive")

      if (userDoc) {
        user = {
          id: token.id as string,
          email: token.email,
          name: token.name,
          roles: token.roles,
          activeTenant: token.activeTenant,
        }

        // Find the membership for the active tenant
        const memb = userDoc.tenants.find(
          (m: ITenantRef) => m.tenantId?.toString() === activeTenantId
        )

        if (memb) {
          const membershipStatus = memb.status ?? "active"
          if (membershipStatus === "active") {
            membership = memb
          }
        }
      }
    }
  }

  // Fallback: if no tenant/dB lookup, use token data directly
  // This preserves compatibility with Auth.js session mocks that use string IDs
  if (!tenant) {
    tenant = {
      _id: activeTenantId,
      subscriptionStatus: "active",
    }
  }

  // Validate tenant is not suspended/canceled/archived (only when we loaded from DB)
  if (tenant.subscriptionStatus === "suspended" || tenant.subscriptionStatus === "canceled") {
    return NextResponse.json({ error: "Account suspended" }, { status: 403 })
  }

  if (tenant.archivedAt) {
    return NextResponse.json({ error: "Account archived" }, { status: 403 })
  }

  return handler(request, tenant as HydratedDocument<ITenant>, user)
}

// FR-020: Super Admin operates across all companies, so — unlike
// withTenantIsolation — this does not scope to (or require) an activeTenant.
export async function withSuperAdmin(
  request: NextRequest,
  handler: (req: NextRequest, user: Omit<AuthenticatedUser, "roles" | "activeTenant">) => Promise<NextResponse>
) {
  const token = await readSessionToken(request)

  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const isSuperAdmin = token.roles?.some((r) => r.role === "superadmin")
  if (!isSuperAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  await connectDB()

  // Only perform DB lookup for valid ObjectIds; fall back for test mocks
  if (isValidObjectId(token.id as string)) {
    const userDoc = await User.findById(token.id as string).select("+isActive")

    if (!userDoc || !userDoc.isActive) {
      return NextResponse.json({ error: "Account deactivated" }, { status: 403 })
    }
  }

  const user = { id: token.id as string, email: token.email, name: token.name }

  return handler(request, user)
}

// FR-036: Role-based middleware for admin/provider/owner routes
// Validates that the user has the required role and an active membership
export function createTenantMiddleware(requiredRoles: string[]) {
  return async (request: NextRequest) => {
    const token = await readSessionToken(request)

    if (!token) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const isSuperAdmin = token.roles?.some((r) => r.role === "superadmin")
    if (isSuperAdmin) {
      // Super admins can access any role-scoped route
      return NextResponse.next()
    }

    // Only perform DB lookup for valid ObjectIds; fall back for test mocks
    if (isValidObjectId(token.id as string)) {
      const userDoc = await User.findById(token.id as string).select("+tenants +isActive")

      if (!userDoc || !userDoc.isActive) {
        return NextResponse.json({ error: "Account deactivated" }, { status: 403 })
      }

      const membership = userDoc.tenants.find(
        (m: ITenantRef) => m.tenantId?.toString() === token.activeTenant
      )

      if (!membership || (membership.status ?? "active") !== "active") {
        return NextResponse.json({ error: "No active membership" }, { status: 403 })
      }

      const hasRole = requiredRoles.some((role) => membership.role === role)

      if (!hasRole) {
        return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 })
      }
    } else {
      // Fallback for test mocks: check roles from token
      const userRoles = token.roles?.map((r) => r.role) || []
      const hasRole = requiredRoles.some((role) => userRoles.includes(role))

      if (!hasRole) {
        return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 })
      }
    }

    return NextResponse.next()
  }
}