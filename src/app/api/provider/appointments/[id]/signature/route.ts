import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { Provider } from "@/models/Provider"
import ServiceFact from "@/models/ServiceFact"
import { uploadImage } from "@/lib/cloudinary"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      await connectDB()

      const provider = await Provider.findOne({ userId: user.id, tenantId: tenant._id })
      if (!provider) {
        return NextResponse.json({ error: "No provider profile linked to this account for this workspace" }, { status: 403 })
      }

      const fact = await ServiceFact.findOne({ _id: id, tenantId: tenant._id })
      if (!fact) {
        return NextResponse.json({ error: "Service fact not found" }, { status: 404 })
      }
      if (!fact.providerId || fact.providerId.toString() !== provider._id.toString()) {
        return NextResponse.json({ error: "This service fact is not assigned to you" }, { status: 403 })
      }

      const body = await req.json()
      const { signatureData, clientName } = body

      if (!signatureData || typeof signatureData !== "string" || !signatureData.startsWith("data:image/")) {
        return NextResponse.json({ error: "Invalid signature data" }, { status: 400 })
      }

      const base64Data = signatureData.split(",")[1]
      const buffer = Buffer.from(base64Data, "base64")
      const folder = `workplanner/${tenant._id}/${fact._id}/sig`
      const { url } = await uploadImage(buffer, folder)

      fact.signature = {
        data: url,
        signedAt: new Date(),
        signedBy: "provider",
        clientName,
      }
      await fact.save()

      await logAction({
        tenantId: tenant._id,
        userId: user.id,
        action: "signature_capture",
        entity: "ServiceFact",
        entityId: fact._id,
        newData: { clientName, url },
      })

      return NextResponse.json({
        signature: {
          data: url,
          signedAt: fact.signature.signedAt,
          signedBy: fact.signature.signedBy,
          clientName: fact.signature.clientName,
        },
      })
    } catch (error) {
      console.error("Error saving signature:", error)
      return NextResponse.json({ error: "Failed to save signature" }, { status: 500 })
    }
  })
}