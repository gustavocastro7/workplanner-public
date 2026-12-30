import { connectDB } from "@/lib/db"
import Category from "@/models/Category"
import { NextRequest, NextResponse } from "next/server"
import { withTenantIsolation } from "@/middleware/tenant"

export async function GET(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const categories = await Category.find({ tenantId: tenant._id }).sort({ name: 1 }).lean()

      return NextResponse.json({ categories })
    } catch (error) {
      console.error("Error fetching categories:", error)
      return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withTenantIsolation(request, async (req, tenant) => {
    try {
      await connectDB()

      const body = await req.json()
      const { name } = body

      if (!name) {
        return NextResponse.json({ error: "Name is required" }, { status: 400 })
      }

      const existing = await Category.findOne({ tenantId: tenant._id, name })
      if (existing) {
        return NextResponse.json({ error: "Category already exists" }, { status: 409 })
      }

      const category = await Category.create({ tenantId: tenant._id, name })

      return NextResponse.json(category, { status: 201 })
    } catch (error) {
      console.error("Error creating category:", error)
      return NextResponse.json({ error: "Failed to create category" }, { status: 500 })
    }
  })
}
