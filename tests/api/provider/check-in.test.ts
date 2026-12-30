import { describe, it, expect, vi, beforeEach } from "vitest"
import { FAKE_TENANT, jsonRequest } from "../../helpers/tenant"

const mockConnectDB = vi.fn()
const mockProvider = { findOne: vi.fn() }
const mockFact = { findOne: vi.fn(), save: vi.fn() }
const mockLocation = { findOne: vi.fn() }
const mockLogAction = vi.fn()
const mockHaversine = vi.fn()

const FAKE_USER = { id: "user-1" }

vi.mock("@/lib/db", () => ({ connectDB: mockConnectDB }))
vi.mock("@/lib/audit", () => ({ logAction: mockLogAction }))
vi.mock("@/lib/geo", () => ({ haversineDistance: mockHaversine }))
vi.mock("@/middleware/tenant", () => ({
  withTenantIsolation: (req: unknown, handler: (req: unknown, tenant: unknown, user: unknown) => unknown) =>
    handler(req, FAKE_TENANT, FAKE_USER),
}))
vi.mock("@/models/Provider", () => ({ Provider: mockProvider }))
vi.mock("@/models/ServiceFact", () => ({ default: mockFact }))
vi.mock("@/models/Location", () => ({ default: mockLocation }))

const providerAppointmentsByIdCheckInModule = await import("@/app/api/provider/appointments/[id]/check-in/route")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("POST /api/provider/appointments/[id]/check-in", () => {
  it("returns 403 when no provider profile exists", async () => {
    mockProvider.findOne.mockResolvedValue(null)

    const { POST } = providerAppointmentsByIdCheckInModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/check-in", { lat: -23.55, lng: -46.63, accuracy: 10 }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(403)
  })

  it("returns 404 when appointment not found", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    mockFact.findOne.mockResolvedValue(null)

    const { POST } = providerAppointmentsByIdCheckInModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/missing/check-in", { lat: -23.55, lng: -46.63, accuracy: 10 }),
      { params: Promise.resolve({ id: "missing" }) }
    )

    expect(response.status).toBe(404)
  })

  it("returns 403 when appointment belongs to different provider", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    mockFact.findOne.mockResolvedValue({
      providerId: "other-provider",
      save: vi.fn(),
      toObject: () => ({}),
    })

    const { POST } = providerAppointmentsByIdCheckInModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/check-in", { lat: -23.55, lng: -46.63, accuracy: 10 }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(403)
  })

  it("returns 400 when already checked in", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    mockFact.findOne.mockResolvedValue({
      providerId: "prov1",
      checkedInAt: new Date(),
      save: vi.fn(),
      toObject: () => ({}),
    })

    const { POST } = providerAppointmentsByIdCheckInModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/check-in", { lat: -23.55, lng: -46.63, accuracy: 10 }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(400)
  })

  it("returns 400 for invalid GPS data", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    const appointment = {
      providerId: "prov1",
      checkedInAt: undefined,
      save: vi.fn(),
      toObject: () => ({}),
    }
    mockFact.findOne.mockResolvedValue(appointment)

    const { POST } = providerAppointmentsByIdCheckInModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/check-in", { lat: "invalid", lng: -46.63, accuracy: 10 }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(400)
  })

  it("successfully checks in when within range", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    const appointment = {
      providerId: "prov1",
      locationId: "loc1",
      checkedInAt: undefined,
      checkedInLocation: undefined,
      save: vi.fn().mockResolvedValue(undefined),
      toObject: () => ({ _id: "apt1", checkedInAt: new Date() }),
    }
    mockFact.findOne.mockResolvedValue(appointment)
    mockLocation.findOne.mockResolvedValue({
      _id: "loc1",
      coordinates: { lat: -23.55, lng: -46.63 },
    })
    mockHaversine.mockReturnValue(50) // 50m - within 100m range

    const { POST } = providerAppointmentsByIdCheckInModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/check-in", { lat: -23.55, lng: -46.63, accuracy: 10 }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(200)
    expect(appointment.checkedInAt).toBeDefined()
    expect(appointment.checkedInLocation).toEqual({ lat: -23.55, lng: -46.63, accuracy: 10 })
    expect(appointment.save).toHaveBeenCalled()
    expect(mockLogAction).toHaveBeenCalled()
  })

  it("rejects check-in when too far from location", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    const appointment = {
      providerId: "prov1",
      locationId: "loc1",
      checkedInAt: undefined,
      save: vi.fn(),
      toObject: () => ({}),
    }
    mockFact.findOne.mockResolvedValue(appointment)
    mockLocation.findOne.mockResolvedValue({
      _id: "loc1",
      coordinates: { lat: -23.55, lng: -46.63 },
    })
    mockHaversine.mockReturnValue(150) // 150m - outside 100m range

    const { POST } = providerAppointmentsByIdCheckInModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/check-in", { lat: -23.56, lng: -46.64, accuracy: 10 }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(400)
    const body = await response.json()
    expect(body.error).toContain("Muito longe do local")
  })

  it("allows check-in when location has no coordinates", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    const appointment = {
      providerId: "prov1",
      locationId: "loc1",
      checkedInAt: undefined,
      save: vi.fn().mockResolvedValue(undefined),
      toObject: () => ({ _id: "apt1" }),
    }
    mockFact.findOne.mockResolvedValue(appointment)
    mockLocation.findOne.mockResolvedValue({ _id: "loc1", coordinates: undefined })

    const { POST } = providerAppointmentsByIdCheckInModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/check-in", { lat: -23.55, lng: -46.63, accuracy: 10 }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(200)
    expect(mockHaversine).not.toHaveBeenCalled()
    expect(mockLogAction).toHaveBeenCalled()
  })

  it("records the check-in without any location lookup when the fact has no locationId", async () => {
    mockProvider.findOne.mockResolvedValue({ _id: "prov1", userId: "user1", tenantId: FAKE_TENANT._id })
    const fact = {
      providerId: "prov1",
      locationId: undefined,
      locationNote: "portao azul",
      checkedInAt: undefined,
      checkedInLocation: undefined,
      save: vi.fn().mockResolvedValue(undefined),
      toObject: () => ({ _id: "apt1" }),
    }
    mockFact.findOne.mockResolvedValue(fact)

    const { POST } = providerAppointmentsByIdCheckInModule
    const response = await POST(
      jsonRequest("http://localhost/api/provider/appointments/apt1/check-in", { lat: -23.55, lng: -46.63, accuracy: 10 }),
      { params: Promise.resolve({ id: "apt1" }) }
    )

    expect(response.status).toBe(200)
    expect(mockLocation.findOne).not.toHaveBeenCalled()
    expect(mockHaversine).not.toHaveBeenCalled()
    expect(fact.checkedInLocation).toEqual({ lat: -23.55, lng: -46.63, accuracy: 10 })
    expect(fact.save).toHaveBeenCalled()
  })
})
