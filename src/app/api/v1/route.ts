import { NextResponse } from "next/server"

export async function GET() {
  return NextResponse.json({
    name: "WorkPlanner Public API",
    version: "1.0.0",
    documentation: "/api/v1/openapi.json",
    health: "/api/v1/health",
    authentication: "Authorization: Bearer <api-key> or X-Api-Key: <api-key>",
  })
}
