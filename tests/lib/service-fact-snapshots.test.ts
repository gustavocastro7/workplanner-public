import { describe, it, expect } from "vitest"
import mongoose from "mongoose"
import {
  buildClientSnapshot,
  buildLocationSnapshot,
  buildProviderSnapshot,
  buildItemSnapshot,
} from "@/lib/service-fact/snapshots"

const id = () => new mongoose.Types.ObjectId()

describe("snapshots", () => {
  it("copies only the client fields the fact keeps", () => {
    const clientId = id()
    const snap = buildClientSnapshot({
      _id: clientId,
      name: "Ana",
      email: "ana@example.com",
      phone: "555",
      cpf: "should-not-leak",
    } as never)
    expect(snap).toEqual({ _id: clientId, name: "Ana", email: "ana@example.com", phone: "555" })
  })

  it("returns undefined for a location when none is given", () => {
    expect(buildLocationSnapshot(null)).toBeUndefined()
  })

  it("copies the location address fields", () => {
    const locId = id()
    const snap = buildLocationSnapshot({ _id: locId, name: "Casa", address: "Rua A", city: "Itajaí", state: "SC" } as never)
    expect(snap).toEqual({ _id: locId, name: "Casa", address: "Rua A", city: "Itajaí", state: "SC" })
  })

  it("returns undefined for a provider when the fact is unassigned", () => {
    expect(buildProviderSnapshot(null)).toBeUndefined()
  })

  it("snapshots service name, category and duration into an item", () => {
    const serviceId = id()
    const item = buildItemSnapshot({ _id: serviceId, name: "Limpeza", category: "cleaning", estimatedDuration: 60 } as never)
    expect(item).toEqual({
      serviceId,
      serviceSnapshot: { name: "Limpeza", category: "cleaning", estimatedDuration: 60 },
    })
  })
})
