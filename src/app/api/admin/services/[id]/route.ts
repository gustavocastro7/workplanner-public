import mongoose from "mongoose"
import { NextRequest, NextResponse } from "next/server"

import { connectDB } from "@/lib/db"
import { logAction } from "@/lib/audit"
import { withTenantIsolation } from "@/middleware/tenant"
import Service from "@/models/Service"

type RouteContext = { params: Promise<{ id: string }> }

const notFound = () => NextResponse.json({ error: "Service not found" }, { status: 404 })
const badRequest = (error: string) => NextResponse.json({ error }, { status: 400 })

export async function GET(request: NextRequest, { params }: RouteContext) {
  const { id } = await params
  return withTenantIsolation(request, async (_req, tenant) => {
    try {
      if (!mongoose.isValidObjectId(id)) return notFound()
      await connectDB()

      const service = await Service.findOne({ _id: id, tenantId: tenant._id }).lean()
      if (!service) return notFound()

      return NextResponse.json(service)
    } catch (error) {
      console.error("Error fetching service:", error)
      return NextResponse.json({ error: "Failed to fetch service" }, { status: 500 })
    }
  })
}

export async function PUT(request: NextRequest, { params }: RouteContext) {
  const { id } = await params
  return withTenantIsolation(request, async (req, tenant, user) => {
    try {
      if (!mongoose.isValidObjectId(id)) return notFound()

      const body = await req.json()
      const set: Record<string, unknown> = {}

      if (body.name !== undefined) {
        if (typeof body.name !== "string" || !body.name.trim()) return badRequest("name is required")
        set.name = body.name.trim()
      }
      if (body.category !== undefined) {
        if (typeof body.category !== "string" || !body.category.trim()) return badRequest("category is required")
        set.category = body.category.trim()
      }
      if (body.description !== undefined) {
        if (typeof body.description !== "string") return badRequest("description must be a string")
        set.description = body.description
      }
      if (body.estimatedDuration !== undefined) {
        if (typeof body.estimatedDuration !== "number" || !(body.estimatedDuration > 0)) {
          return badRequest("estimatedDuration must be greater than zero")
        }
        set.estimatedDuration = body.estimatedDuration
      }
      if (body.defaultPrice !== undefined) {
        if (typeof body.defaultPrice !== "number" || body.defaultPrice < 0) {
          return badRequest("defaultPrice must not be negative")
        }
        set.defaultPrice = body.defaultPrice
      }
      for (const field of ["isActive", "requiresLocation"] as const) {
        if (body[field] === undefined) continue
        if (typeof body[field] !== "boolean") return badRequest(`${field} must be a boolean`)
        set[field] = body[field]
      }

      if (Object.keys(set).length === 0) return badRequest("No valid fields to update")

      await connectDB()

      const current = await Service.findOne({ _id: id, tenantId: tenant._id }).lean()
      if (!current) return notFound()

      const updated = await Service.findOneAndUpdate(
        { _id: id, tenantId: tenant._id },
        { $set: set },
        { new: true, runValidators: true }
      )
      if (!updated) return notFound()

      await logAction({
        tenantId: tenant._id,
        userId: user.id,
        action: "updated",
        entity: "Service",
        entityId: id,
        oldData: current,
        newData: set,
      })

      return NextResponse.json(updated)
    } catch (error) {
      console.error("Error updating service:", error)
      return NextResponse.json({ error: "Failed to update service" }, { status: 500 })
    }
  })
}
