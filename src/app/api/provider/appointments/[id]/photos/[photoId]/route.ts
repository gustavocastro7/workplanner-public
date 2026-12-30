import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { Provider } from "@/models/Provider"
import ServiceFact from "@/models/ServiceFact"
import { deleteImage } from "@/lib/cloudinary"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; photoId: string }> },
) {
  const { id, photoId } = await params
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

      const photoIndex = fact.photos?.findIndex((p: { _id?: string }) => p._id === photoId)
      if (photoIndex === undefined || photoIndex === -1) {
        return NextResponse.json({ error: "Photo not found" }, { status: 404 })
      }

      const photo = fact.photos[photoIndex]
      await deleteImage(photo._id)

      fact.photos.splice(photoIndex, 1)
      await fact.save()

      await logAction({
        tenantId: tenant._id,
        userId: user.id,
        action: "photo_delete",
        entity: "ServiceFact",
        entityId: fact._id,
        oldData: { photoId },
      })

      return NextResponse.json({ success: true })
    } catch (error) {
      console.error("Error deleting photo:", error)
      return NextResponse.json({ error: "Failed to delete photo" }, { status: 500 })
    }
  })
}