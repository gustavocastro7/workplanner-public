import { NextResponse } from "next/server"

export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string
  ) {
    super(message)
    this.name = "AppError"
  }
}

export function errorResponse(error: unknown, fallback: string) {
  if (error instanceof AppError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }

  console.error(fallback, error)
  return NextResponse.json({ error: fallback }, { status: 500 })
}