import { describe, it, expect, vi, beforeEach } from "vitest"

const mockAuditLog = { create: vi.fn() }

vi.mock("@/models/AuditLog", () => ({ default: mockAuditLog }))

const auditModule = await import("@/lib/audit")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("logAction (FR-027)", () => {
  it("writes an audit log entry with the given fields", async () => {
    mockAuditLog.create.mockResolvedValue({})

    const { logAction } = auditModule
    await logAction({
      tenantId: "t1",
      userId: "u1",
      action: "status_change",
      entity: "Appointment",
      entityId: "a1",
      oldData: { status: "scheduled" },
      newData: { status: "executed" },
    })

    expect(mockAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: "t1", userId: "u1", action: "status_change", entity: "Appointment" })
    )
  })

  it("never throws when the write fails (fire-and-forget)", async () => {
    mockAuditLog.create.mockRejectedValue(new Error("DB down"))

    const { logAction } = auditModule
    await expect(
      logAction({ tenantId: "t1", userId: "u1", action: "status_change", entity: "Appointment", entityId: "z1" })
    ).resolves.toBeUndefined()
  })

  // D-012: login and token-based password reset happen before a workspace is
  // chosen, so the entry legitimately carries no tenant.
  it("records an account-level event without a tenant", async () => {
    mockAuditLog.create.mockResolvedValue({})

    const { logAction } = auditModule
    await logAction({ userId: "u1", action: "login", entity: "User", entityId: "u1" })

    expect(mockAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: undefined, userId: "u1", action: "login" })
    )
  })
})
