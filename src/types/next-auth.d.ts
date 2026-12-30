import type { DefaultSession } from "next-auth"

export interface UserTenantRole {
  // Absent for superadmin, which is platform-wide. Guards that compare this
  // against an active tenant therefore never match a superadmin entry, which
  // is the intended behaviour — superadmin access goes through withSuperAdmin.
  tenantId?: string | undefined
  role: string
}

declare module "next-auth" {
  interface User {
    roles?: UserTenantRole[] | undefined
    activeTenant?: string | undefined
    theme?: string | undefined
  }

  interface Session {
    user: {
      id: string
      roles?: UserTenantRole[] | undefined
      activeTenant?: string | undefined
      theme?: string | undefined
    } & DefaultSession["user"]
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id?: string | undefined
    roles?: UserTenantRole[] | undefined
    activeTenant?: string | undefined
    theme?: string | undefined
  }
}
