import { withTenantIsolation } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import { Provider } from "@/models/Provider"
import ServiceFact from "@/models/ServiceFact"
import { uploadImage } from "@/lib/cloudinary"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

const MAX_PHOTOS = 10
const MAX_FILE_SIZE = 5 * 1024 * 1024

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

      const formData = await req.formData()
      const file = formData.get("file") as File | null

      if (!file) {
        return NextResponse.json({ error: "No file provided" }, { status: 400 })
      }

      if (!file.type.startsWith("image/")) {
        return NextResponse.json({ error: "File must be an image" }, { status: 400 })
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json({ error: "File too large (max 5MB)" }, { status: 400 })
      }

      const currentPhotos = fact.photos?.length || 0
      if (currentPhotos >= MAX_PHOTOS) {
        return NextResponse.json({ error: `Maximum ${MAX_PHOTOS} photos allowed` }, { status: 400 })
      }

      const buffer = Buffer.from(await file.arrayBuffer())
      const folder = `workplanner/${tenant._id}/${fact._id}`
      const { url, thumbUrl, publicId } = await uploadImage(buffer, folder)

      const photo = {
        url,
        thumbUrl,
        caption: "",
        uploadedAt: new Date(),
        uploadedBy: user.id,
        _id: publicId,
      }

      if (!fact.photos) fact.photos = []
      fact.photos.push(photo)
      await fact.save()

      await logAction({
        tenantId: tenant._id,
        userId: user.id,
        action: "photo_upload",
        entity: "ServiceFact",
        entityId: fact._id,
        newData: { photoId: publicId, url, thumbUrl },
      })

      return NextResponse.json({ photo })
    } catch (error) {
      console.error("Error uploading photo:", error)
      return NextResponse.json({ error: "Failed to upload photo" }, { status: 500 })
    }
  })
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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

      return NextResponse.json({ photos: fact.photos || [] })
    } catch (error) {
      console.error("Error fetching photos:", error)
      return NextResponse.json({ error: "Failed to fetch photos" }, { status: 500 })
    }
  })
}