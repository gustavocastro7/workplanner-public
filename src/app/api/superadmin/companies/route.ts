import { withSuperAdmin } from "@/middleware/tenant"
import { connectDB } from "@/lib/db"
import Tenant from "@/models/Tenant"
import Subscription from "@/models/Subscription"
import User from "@/models/User"
import { logAction } from "@/lib/audit"
import { NextRequest, NextResponse } from "next/server"

function slugify(name: string) {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
}

// FR-020: super admin views/creates companies, each starting on a Trial subscription.
export async function GET(request: NextRequest) {
  return withSuperAdmin(request, async () => {
    try {
      await connectDB()

      const tenants = await Tenant.find().sort({ createdAt: -1 }).lean()
      const tenantIds = tenants.map((t) => t._id)
      const subscriptions = await Subscription.find({ tenantId: { $in: tenantIds } }).lean()
      const subscriptionByTenant = new Map(subscriptions.map((s) => [s.tenantId.toString(), s]))

      return NextResponse.json({
        companies: tenants.map((t) => ({ ...t, subscription: subscriptionByTenant.get(t._id.toString()) })),
      })
    } catch (error) {
      console.error("Error fetching companies:", error)
      return NextResponse.json({ error: "Failed to fetch companies" }, { status: 500 })
    }
  })
}

export async function POST(request: NextRequest) {
  return withSuperAdmin(request, async (req, user) => {
    try {
      await connectDB()

      const body = await req.json()
      const { name, contactEmail, plan, adminName, adminEmail, adminPassword } = body

      if (!name || !contactEmail) {
        return NextResponse.json({ error: "name and contactEmail are required" }, { status: 400 })
      }

      let slug = slugify(name)
      if (await Tenant.findOne({ slug })) {
        slug = `${slug}-${Date.now().toString(36)}`
      }

      const tenant = await Tenant.create({ name, slug, contactEmail, subscriptionStatus: "trial" })

      const now = new Date()
      const trialEnd = new Date(now)
      trialEnd.setDate(trialEnd.getDate() + 14)
      await Subscription.create({
        tenantId: tenant._id,
        plan: plan || "starter",
        status: "trial",
        currentPeriodStart: now,
        currentPeriodEnd: trialEnd,
        trialEndsAt: trialEnd,
      })

      let createdAdmin = null
      if (adminName && adminEmail && adminPassword) {
        const existingUser = await User.findOne({ email: adminEmail })
        if (existingUser) {
          existingUser.tenants.push({ tenantId: tenant._id, role: "admin" })
          if (!existingUser.activeTenant) existingUser.activeTenant = tenant._id
          await existingUser.save()
          createdAdmin = existingUser
        } else {
          createdAdmin = await new User({
            name: adminName,
            email: adminEmail,
            password: adminPassword,
            isActive: true,
            tenants: [{ tenantId: tenant._id, role: "admin" }],
            activeTenant: tenant._id,
          }).save()
        }

        await logAction({
          tenantId: tenant._id,
          userId: user.id,
          action: "user_created",
          entity: "User",
          entityId: createdAdmin._id,
          newData: { email: adminEmail, role: "admin" },
        })
      }

      return NextResponse.json({ tenant, adminCreated: !!createdAdmin }, { status: 201 })
    } catch (error) {
      console.error("Error creating company:", error)
      return NextResponse.json({ error: "Failed to create company" }, { status: 500 })
    }
  })
}
