import { NextResponse } from "next/server"
import { pingDatabase } from "@/lib/mongodb"
import type { HealthStatus } from "@/types"

function buildMeta() {
  return {
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.APP_VERSION,
    commit: process.env.VERCEL_GIT_COMMIT_SHA || null,
  }
}

export async function GET() {
  try {
    const database = await pingDatabase()

    if (database === "disconnected") {
      const body: HealthStatus = { status: "error", ...buildMeta(), database: "disconnected" }
      return NextResponse.json(body, { status: 503 })
    }

    const body: HealthStatus = { status: "ok", ...buildMeta(), database: "connected" }
    return NextResponse.json(body)
  } catch {
    const body: HealthStatus = { status: "error", ...buildMeta(), database: "error" }
    return NextResponse.json(body, { status: 503 })
  }
}
