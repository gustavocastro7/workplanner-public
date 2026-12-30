import { describe, it, expect, vi, beforeEach } from "vitest"
import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"

const mockConnectDB = vi.fn()
const mockProvider = { findOne: vi.fn() }
const mockFact = { findOne: vi.fn(), save: vi.fn() }
const mockUploadImage = vi.fn()
const mockLogAction = vi.fn()

const FAKE_USER = { id: "user-1" }

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/lib/cloudinary", () => ({ uploadImage: mockUploadImage }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_TENANT, FAKE_USER),
}))
vi.mock("@/models/Provider", () => ({ Provider: mockProvider }))
vi.mock("@/models/ServiceFact", () => ({ default: mockFact }))

const providerAppointmentsByIdSignatureModule = await import("@/app/api/provider/appointments/[id]/signature/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/provider/appointments/[id]/signature", () => {
  it("returns 403 when no provider profile exists", async () => {
    mockProvider.findOne.mockResolvedValue(null)

    const { POST } = providerAppointmentsByIdSignatureModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/signature", { signatureData: "data:image/png;base64,test" }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(403)
  })

  it("returns 404 when appointment not found", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    mockFact.findOne.mockResolvedValue(null)

    const { POST } = providerAppointmentsByIdSignatureModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/missing/signature", { signatureData: "data:image/png;base64,test" }),
      { params: Promise.resolve({ id: "missing" }) }
    )

    expect(response.status).toBe(404)
  })

  it("returns 403 when appointment belongs to different provider", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    mockFact.findOne.mockResolvedValue({
      providerId: "other-provider",
      save: vi.fn(),
    })

    const { POST } = providerAppointmentsByIdSignatureModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/signature", { signatureData: "data:image/png;base64,test" }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(403)
  })

  it("returns 400 for invalid signature data", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    mockFact.findOne.mockResolvedValue({
      providerId: "prov1",
      save: vi.fn(),
    })

    const { POST } = providerAppointmentsByIdSignatureModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/signature", { signatureData: "invalid" }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(400)
  })

  it("successfully saves signature", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    const appointment: {
      providerId: string
      signature?: { data: string; signedAt: Date; signedBy?: string; clientName?: string } | undefined
      save: ReturnType<typeof vi.fn>
    } = {
      providerId: "prov1",
      signature: undefined,
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockFact.findOne.mockResolvedValue(appointment)
    mockUploadImage.mockResolvedValue({
      url: "https://cloudinary.com/signature.png",
      thumbUrl: "https://cloudinary.com/thumb.png",
      publicId: "sig123",
    })

    const { POST } = providerAppointmentsByIdSignatureModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/signature", {
        signatureData: "data:image/png;base64,testdata",
        clientName: "João Silva",
      }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.signature).toBeDefined()
    expect(body.signature.data).toBe("https://cloudinary.com/signature.png")
    expect(body.signature.clientName).toBe("João Silva")
    expect(body.signature.signedBy).toBe("provider")
    expect(appointment.signature).toBeDefined()
    expect(appointment.signature!.data).toBe("https://cloudinary.com/signature.png")
    expect(appointment.save).toHaveBeenCalled()
    expect(mockLogAction).toHaveBeenCalled()
  })

  it("saves signature without client name", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    const appointment = {
      providerId: "prov1",
      signature: undefined,
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockFact.findOne.mockResolvedValue(appointment)
    mockUploadImage.mockResolvedValue({
      url: "https://cloudinary.com/signature.png",
      thumbUrl: "https://cloudinary.com/thumb.png",
      publicId: "sig123",
    })

    const { POST } = providerAppointmentsByIdSignatureModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/signature", {
        signatureData: "data:image/png;base64,testdata",
      }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.signature.clientName).toBeUndefined()
  })

  it("overwrites existing signature", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    const appointment = {
      providerId: "prov1",
      signature: { data: "https://old.com/sig.png", signedAt: new Date("2024-01-01") },
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockFact.findOne.mockResolvedValue(appointment)
    mockUploadImage.mockResolvedValue({
      url: "https://cloudinary.com/new-sig.png",
      thumbUrl: "https://cloudinary.com/thumb.png",
      publicId: "sig456",
    })

    const { POST } = providerAppointmentsByIdSignatureModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/signature", {
        signatureData: "data:image/png;base64,newdata",
      }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.signature.data).toBe("https://cloudinary.com/new-sig.png")
    expect(appointment.signature.data).toBe("https://cloudinary.com/new-sig.png")
  })
})