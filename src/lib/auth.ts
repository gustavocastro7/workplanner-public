import NextAuth from "next-auth"
import CredentialsProvider from "next-auth/providers/credentials"
import { connectDB } from "@/lib/db"
import User, { type ITenantRef } from "@/models/User"
import { logAction } from "@/lib/audit"
import { isDemoEmail, resetDemoTenant } from "@/lib/demo"
import bcrypt from "bcryptjs"

export const { handlers, signIn, signOut, auth } = NextAuth({
  // Without this, NextAuth derives the request origin from AUTH_URL instead
  // of the incoming Host header, so redirects break whenever the app is
  // reached by an address other than AUTH_URL's (e.g. the LAN IP from a
  // phone, when AUTH_URL is still the docker-compose default localhost:3000).
  trustHost: true,
  pages: {
    signIn: "/auth/signin",
    error: "/auth/error",
  },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Email and password are required")
        }

        await connectDB()

        const email = credentials.email as string
        const password = credentials.password as string

        const user = await User.findOne({ email }).select("+password")

        if (!user || !user.password) {
          throw new Error("Invalid credentials")
        }

        const isValid = await bcrypt.compare(password, user.password)

        if (!isValid) {
          throw new Error("Invalid credentials")
        }

        if (!user.isActive) {
          throw new Error("Account is deactivated")
        }

        // Restore the sandbox before handing over the session, so whatever the
        // previous visitor left behind is gone by the time this one lands on
        // the agenda. A failure here must not block the login.
        if (isDemoEmail(user.email)) {
          try {
            await resetDemoTenant()
          } catch (error) {
            console.error("Failed to reset demo tenant on sign-in:", error)
          }
        }

        // D-012: only successful logins are recorded. Failures throw above and
        // are deliberately not logged here — an audit row per rejected attempt
        // turns the trail into an unauthenticated write endpoint.
        await logAction({
          tenantId: user.activeTenant,
          userId: user._id,
          action: "login",
          entity: "User",
          entityId: user._id,
        })

        return {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          roles: user.tenants.map((t: ITenantRef) => ({ tenantId: t.tenantId?.toString(), role: t.role })),
          activeTenant: user.activeTenant?.toString(),
          theme: user.themePreference ?? "pastel",
        }
      },
    }),
  ],
  callbacks: {
    // FR-033/FR-034: workspace switching updates the session via
    // useSession().update({ activeTenant }), which re-enters this callback
    // with trigger === "update" instead of a fresh `user` from authorize().
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id
        token.roles = user.roles
        token.activeTenant = user.activeTenant
        token.theme = user.theme
      }
      if (trigger === "update" && session?.activeTenant) {
        const hasRole = (token.roles ?? []).some((r) => r.tenantId === session.activeTenant)
        if (hasRole) {
          token.activeTenant = session.activeTenant
        }
      }
      if (trigger === "update" && session?.theme) {
        token.theme = session.theme
      }
      if (trigger === "update" && session?.email) {
        token.email = session.email
      }
      return token
    },
    async session({ session, token }) {
      if (token) {
        session.user.id = token.id as string
        session.user.roles = token.roles
        session.user.activeTenant = token.activeTenant
        session.user.theme = token.theme
      }
      return session
    },
  },
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60,
  },
  events: {
    // The sandbox is restored on sign-out *and* on sign-in (see authorize).
    // Sign-out alone would not be enough: most visitors just close the tab, and
    // their edits would greet the next one. Resetting on the way in is what
    // actually guarantees a clean slate.
    async signOut(message) {
      const email = "token" in message ? message.token?.email : undefined
      if (!isDemoEmail(email)) return
      try {
        await connectDB()
        await resetDemoTenant()
      } catch (error) {
        console.error("Failed to reset demo tenant on sign-out:", error)
      }
    },
  },
  secret: process.env.AUTH_SECRET as string,
})