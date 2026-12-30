import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { signUploadToken } from "@/lib/upload-token"
import ServiceFact from "@/models/ServiceFact"
import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      const tenantId = tenant._id?.toString() ?? ''
      await connectDB()

      const appointment = await ServiceFact.findOne({ _id: id, tenantId: tenant._id })
      if (!appointment) {
        return NextResponse.json({ error: "Appointment not found" }, { status: 404 })
      }

      const token = signUploadToken({
        tenantId,
        serviceFactId: id,
        providerId: appointment.providerId?.toString() ?? "",
      })

      const baseUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? `https://workplanner.example.com`}`
      const magicLink = `${baseUrl}/upload/${token}`

      return NextResponse.json({
        token,
        URL: magicLink,
      })
    } catch (error) {
      console.error("Error generating upload link:", error)
      return NextResponse.json({ error: "Failed to generate link" }, { status: 500 })
    }
  })
}