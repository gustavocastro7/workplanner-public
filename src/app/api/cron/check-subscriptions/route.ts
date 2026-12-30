import { connectDB } from "@/lib/db"
import { checkExpiredSubscriptions } from "@/lib/subscriptions"
import { NextRequest, NextResponse } from "next/server"

// Vercel Cron (see vercel.json) — runs daily to flip expired subscriptions to
// Overdue (FR-032).
export async function GET(request: NextRequest) {
  if (process.env.CRON_SECRET) {
    const authHeader = request.headers.get("authorization")
    if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
  }

  try {
    await connectDB()
    const results = await checkExpiredSubscriptions()
    return NextResponse.json({ processed: results.length, results })
  } catch (error) {
    console.error("Error checking subscriptions:", error)
    return NextResponse.json({ error: "Failed to check subscriptions" }, { status: 500 })
  }
}
