import { describe, it, expect, vi, beforeEach } from "vitest"
import mongoose from "mongoose"
import { mockQuery } from "../helpers/mongoose"

const mockUser = { find: vi.fn(), findOne: vi.fn(), aggregate: vi.fn(), countDocuments: vi.fn() }
const mockProvider = { find: vi.fn() }
const mockLocation = { find: vi.fn() }

vi.mock("@/models/User", () => ({ default: mockUser }))
vi.mock("@/models/Provider", () => ({ Provider: mockProvider }))
vi.mock("@/models/Location", () => ({ default: mockLocation }))

const memberships = await import("@/lib/memberships")

beforeEach(() => {
  vi.clearAllMocks()
})

describe("toTenantUserDto", () => {
  it("normalizes a legacy membership and never exposes invite secrets", () => {
    const dto = memberships.toTenantUserDto(
      {
        _id: "user-1",
        name: "Ana",
        email: "ana@test.com",
        phone: "1199",
        isActive: true,
        tenants: [
          {
            tenantId: "tenant-1",
            role: "admin",
            inviteTokenHash: "secret",
            inviteExpiresAt: new Date("2026-11-01"),
          },
        ],
      },
      []
    )

    expect(dto.membership.status).toBe("active")
    expect(JSON.stringify(dto)).not.toContain("secret")
    expect(dto).toMatchObject({ _id: "user-1", name: "Ana", email: "ana@test.com" })
  })

  it("attaches linked providers and locations", () => {
    const dto = memberships.toTenantUserDto(
      {
        _id: "user-1",
        name: "Ana",
        email: "ana@test.com",
        isActive: true,
        tenants: [{ tenantId: "tenant-1", role: "provider", status: "active" }],
      },
      [
        { type: "provider", id: "p1", name: "Ana Provider" },
        { type: "location", id: "l1", name: "Casa" },
      ]
    )

    expect(dto.linkedEntities).toEqual([
      { type: "provider", id: "p1", name: "Ana Provider" },
      { type: "location", id: "l1", name: "Casa" },
    ])
  })
})

describe("listTenantMemberships", () => {
  it("returns a paginated, filtered list with summary", async () => {
    const tenantId = new mongoose.Types.ObjectId()
    mockUser.find.mockReturnValue(
      mockQuery([
        {
          _id: "user-1",
          name: "Ana",
          email: "ana@test.com",
          isActive: true,
          tenants: [{ tenantId, role: "admin", status: "active" }],
        },
      ])
    )
    mockUser.countDocuments.mockResolvedValue(1)
    mockUser.aggregate.mockResolvedValue([{ total: 1, admins: 1, providers: 0, owners: 0, invited: 0, suspended: 0 }])
    mockProvider.find.mockReturnValue(mockQuery([{ _id: "p1", name: "Ana Provider", userId: "user-1" }]))
    mockLocation.find.mockReturnValue(mockQuery([]))

    const result = await memberships.listTenantMemberships(tenantId, { search: "ana", role: "admin", page: 1, limit: 20 })

    expect(result.users).toHaveLength(1)
    expect(result.users[0].membership.role).toBe("admin")
    expect(result.summary).toEqual({ total: 1, admins: 1, providers: 0, owners: 0, invited: 0, suspended: 0 })
    expect(result.pagination).toEqual({ page: 1, limit: 20, total: 1, pages: 1 })
  })

  it("escapes user input before building the search regex", () => {
    expect(memberships.escapeRegex("a+b(c)")).toBe("a\\+b\\(c\\)")
  })
})

describe("getTenantMembership", () => {
  it("returns null when the user does not belong to the tenant", async () => {
    mockUser.findOne.mockReturnValue(mockQuery(null))

    expect(await memberships.getTenantMembership("tenant-1", "user-9")).toBeNull()
  })
})