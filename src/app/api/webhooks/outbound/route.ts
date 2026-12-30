import { NextRequest, NextResponse } from "next/server"
import { processDeliveries } from "@/lib/webhooks"

// Force this route to be dynamically evaluated, never cached
export const dynamic = "force-dynamic"
// Increase execution time limit for webhook processing
export const maxDuration = 60

export async function POST(request: NextRequest) {
  // Simple auth check to ensure only our systems can trigger this
  const secret = request.headers.get("x-internal-secret") || new URL(request.url).searchParams.get("secret")
  
  const expectedSecret = process.env.CRON_SECRET || "dev_secret"
  
  if (secret !== expectedSecret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const count = await processDeliveries()
    return NextResponse.json({ success: true, processed: count })
  } catch (error) {
    console.error("Error processing webhooks:", error)
    return NextResponse.json({ error: "Failed to process webhooks" }, { status: 500 })
  }
}

// GET handler for Vercel Cron
export async function GET(request: NextRequest) {
  return POST(request)
}
