import { NextResponse } from "next/server"

// Route protection lives in two places that can actually read the session:
//   - page layouts redirect unauthenticated visitors to /auth/signin;
//   - API handlers call withTenantIsolation/withSuperAdmin (getToken).
// This proxy only exists to keep the matcher contract and to leave room for
// edge-compatible checks. It must not import @/lib/auth: that module pulls in
// Mongoose and bcrypt, which are not available in the proxy runtime.
export default function proxy(_request: Request) {
  return NextResponse.next()
}

export const config = {
  // api/auth/* (NextAuth's own csrf/session/callback/signout endpoints) must
  // stay public — the sign-in page depends on them before a session exists.
  // Also exclude auth routes and static assets.
  matcher: [
    "/((?!api/health|api/auth|api/cron|api/webhooks|api/v1|_next/static|_next/image|favicon.ico|manifest.webmanifest|icons|.*\\.png$|auth).*)",
  ],
}
