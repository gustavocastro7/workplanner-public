import { describe, it, expect } from "vitest"
import { haversineDistance } from "@/lib/geo"

describe("haversineDistance", () => {
  it("returns 0 for identical points", () => {
    expect(haversineDistance(-23.55, -46.63, -23.55, -46.63)).toBe(0)
  })

  it("calculates ~111km for 1 degree latitude difference", () => {
    const dist = haversineDistance(0, 0, 1, 0)
    expect(dist).toBeGreaterThan(110000)
    expect(dist).toBeLessThan(112000)
  })

  it("calculates correct distance between known cities", () => {
    const saoPaulo = { lat: -23.5505, lng: -46.6333 }
    const rio = { lat: -22.9068, lng: -43.1729 }
    const dist = haversineDistance(saoPaulo.lat, saoPaulo.lng, rio.lat, rio.lng)
    expect(dist).toBeGreaterThan(350000)
    expect(dist).toBeLessThan(450000)
  })

  it("handles points across the date line", () => {
    const dist = haversineDistance(0, 179, 0, -179)
    expect(dist).toBeGreaterThan(0)
    expect(dist).toBeLessThan(250000)
  })
})
