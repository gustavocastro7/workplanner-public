import { describe, it, expect, vi, beforeEach } from "vitest"
import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"

const mockConnectDB = vi.fn()
const mockProvider = { findOne: vi.fn() }
const mockFact = { findOne: vi.fn(), save: vi.fn() }
const mockUploadImage = vi.fn()
const mockDeleteImage = vi.fn()
const mockLogAction = vi.fn()

const FAKE_USER = { id: "user-1" }

function createFormDataRequest(body: Record<string, unknown>) {
  const formData = new FormData()
  Object.entries(body).forEach(([key, value]) => {
    if (value instanceof File) {
      formData.append(key, value)
    } else {
      formData.append(key, String(value))
    }
  })
  return new Request("http://localhost/api/test", {
    method: "POST",
    body: formData,
  }) as unknown as import("next/server").NextRequest
}

function createDeleteRequest() {
  return new Request("http://localhost/api/test", {
    method: "DELETE",
  }) as unknown as import("next/server").NextRequest
}

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/lib/cloudinary", () => ({ uploadImage: mockUploadImage, deleteImage: mockDeleteImage }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_TENANT, FAKE_USER),
}))
vi.mock("@/models/Provider", () => ({ Provider: mockProvider }))
vi.mock("@/models/ServiceFact", () => ({ default: mockFact }))

const providerAppointmentsByIdPhotosModule = await import("@/app/api/provider/appointments/[id]/photos/route")
const providerAppointmentsByIdPhotosByPhotoIdModule = await import("@/app/api/provider/appointments/[id]/photos/[photoId]/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/provider/appointments/[id]/photos", () => {
  it("returns 403 when no provider profile exists", async () => {
    mockProvider.findOne.mockResolvedValue(null)

    const { POST } = providerAppointmentsByIdPhotosModule
    const response = await POST(
      createFormDataRequest({ file: new File(["test"], "test.jpg", { type: "image/jpeg" }) }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(403)
  })

  it("returns 404 when appointment not found", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    mockFact.findOne.mockResolvedValue(null)

    const { POST } = providerAppointmentsByIdPhotosModule
    const response = await POST(
      createFormDataRequest({ file: new File(["test"], "test.jpg", { type: "image/jpeg" }) }),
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

    const { POST } = providerAppointmentsByIdPhotosModule
    const response = await POST(
      createFormDataRequest({ file: new File(["test"], "test.jpg", { type: "image/jpeg" }) }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(403)
  })

  it("returns 400 when max photos reached", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    mockFact.findOne.mockResolvedValue({
      providerId: "prov1",
      photos: Array(10).fill({ _id: "photo" }),
      save: vi.fn(),
    })

    const { POST } = providerAppointmentsByIdPhotosModule
    const response = await POST(
      createFormDataRequest({ file: new File(["test"], "test.jpg", { type: "image/jpeg" }) }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(400)
  })

  it("returns 400 for non-image file", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    mockFact.findOne.mockResolvedValue({
      providerId: "prov1",
      photos: [],
      save: vi.fn(),
    })

    const { POST } = providerAppointmentsByIdPhotosModule
    const response = await POST(
      createFormDataRequest({ file: new File(["test"], "test.txt", { type: "text/plain" }) }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(400)
  })

  it("successfully uploads photo", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    const appointment = {
      providerId: "prov1",
      photos: [],
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockFact.findOne.mockResolvedValue(appointment)
    mockUploadImage.mockResolvedValue({
      url: "https://cloudinary.com/photo.jpg",
      thumbUrl: "https://cloudinary.com/thumb.jpg",
      publicId: "public123",
    })

    const { POST } = providerAppointmentsByIdPhotosModule
    const response = await POST(
      createFormDataRequest({ file: new File(["test"], "test.jpg", { type: "image/jpeg" }) }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.photo).toBeDefined()
    expect(body.photo.url).toBe("https://cloudinary.com/photo.jpg")
    expect(body.photo.thumbUrl).toBe("https://cloudinary.com/thumb.jpg")
    expect(appointment.photos).toHaveLength(1)
    expect(appointment.save).toHaveBeenCalled()
    expect(mockLogAction).toHaveBeenCalled()
  })
})

describe("GET /api/provider/appointments/[id]/photos", () => {
  it("returns photos for appointment", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    const photos = [{ _id: "photo1", url: "https://example.com/1.jpg", thumbUrl: "https://example.com/thumb1.jpg" }]
    mockFact.findOne.mockResolvedValue({ providerId: "prov1", photos })

    const { GET } = providerAppointmentsByIdPhotosModule
    const response = await GET(
      jsonRequest("http://localhost/api/provider/appointments/apt1/photos", undefined, "GET"),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.photos).toEqual(photos)
  })
})

describe("DELETE /api/provider/appointments/[id]/photos/[photoId]", () => {
  it("returns 403 when no provider profile", async () => {
    mockProvider.findOne.mockResolvedValue(null)

    const { DELETE } = providerAppointmentsByIdPhotosByPhotoIdModule
    const response = await DELETE(
      createDeleteRequest(),
      { params: Promise.resolve({ id: "apt1", photoId: "photo1" }) }
    )

    expect(response.status).toBe(403)
  })

  it("returns 404 when photo not found", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    mockFact.findOne.mockResolvedValue({ providerId: "prov1", photos: [] })

    const { DELETE } = providerAppointmentsByIdPhotosByPhotoIdModule
    const response = await DELETE(
      createDeleteRequest(),
      { params: Promise.resolve({ id: "apt1", photoId: "missing" }) }
    )

    expect(response.status).toBe(404)
  })

  it("successfully deletes photo", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    const appointment = {
      providerId: "prov1",
      photos: [{ _id: "photo1", url: "https://example.com/1.jpg" }],
      save: vi.fn().mockResolvedValue(undefined),
    }
    mockFact.findOne.mockResolvedValue(appointment)
    mockDeleteImage.mockResolvedValue(undefined)

    const { DELETE } = providerAppointmentsByIdPhotosByPhotoIdModule
    const response = await DELETE(
      createDeleteRequest(),
      { params: Promise.resolve({ id: "apt1", photoId: "photo1" }) }
    )

    expect(response.status).toBe(200)
    expect(appointment.photos).toHaveLength(0)
    expect(appointment.save).toHaveBeenCalled()
    expect(mockDeleteImage).toHaveBeenCalledWith("photo1")
    expect(mockLogAction).toHaveBeenCalled()
  })
})