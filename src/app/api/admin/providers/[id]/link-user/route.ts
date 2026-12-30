import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { Provider } from "@/models/Provider"
import { linkUserToTenant } from "@/lib/user-linking"
import { NextRequest, NextResponse } from "next/server"

// FR-033: on-ramp for a provider to log in and see their own agenda —
// creates or attaches a User account with role "provider" for this tenant
// and links it via Provider.userId.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const provider = await Provider.findOne({ _id: id, tenantId: tenant._id })
      if (!provider) {
        return NextResponse.json({ error: "Provider not found" }, { status: 404 })
      }

      const body = await req.json()
      const { name, email, password } = body
      if (!email) {
        return NextResponse.json({ error: "email is required" }, { status: 400 })
      }

      const { user, created } = await linkUserToTenant({
        tenantId: tenant._id,
        role: "provider",
        name: name || provider.name,
        email,
        password,
      })

      provider.userId = user._id
      await provider.save()

      return NextResponse.json({ userId: user._id, created })
    } catch (error) {
      console.error("Error linking provider user:", error)
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to link user" },
        { status: 400 }
      )
    }
  })
}
