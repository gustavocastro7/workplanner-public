import { describe, it, expect } from "vitest"
import mongoose from "mongoose"
import EmailLog from "@/models/EmailLog"

function logRow(type: string) {
  return new EmailLog({
    tenantId: new mongoose.Types.ObjectId(),
    to: "provider@example.invalid",
    type,
    subject: "Agenda",
  })
}

describe("EmailLog.type", () => {
  // The agenda cron and the manual resend route both send type
  // "daily_agenda" (src/app/api/cron/send-daily-agendas/route.ts and
  // src/app/api/admin/providers/[id]/resend-agenda/route.ts). If the schema
  // rejects it, EmailLog.create() inside sendTrackedEmail throws before any
  // email is attempted, the cron returns 500, and no provider is contacted.
  it("accepts the daily_agenda type the agenda routes actually send", async () => {
    await expect(logRow("daily_agenda").validate()).resolves.toBeUndefined()
  })

  it("still accepts the types the other flows send", async () => {
    await expect(logRow("password_reset").validate()).resolves.toBeUndefined()
    await expect(logRow("welcome").validate()).resolves.toBeUndefined()
    await expect(logRow("notification").validate()).resolves.toBeUndefined()
  })

  it("still rejects a type no flow sends", async () => {
    await expect(logRow("not_a_real_type").validate()).rejects.toThrow(/not a valid enum value/)
  })
})
