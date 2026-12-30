// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

import { LocationFormDialog, type LocationRecord } from "@/components/admin/location-form-dialog"

const toast = vi.fn()
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast }) }))

const fetchMock = vi.fn()

const location: LocationRecord = { _id: "l1", name: "Casa", address: "Rua A", city: "Itajaí", state: "SC", zip: "88300" }

beforeEach(() => {
  vi.clearAllMocks()
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) })
  vi.stubGlobal("fetch", fetchMock)
})

describe("LocationFormDialog", () => {
  it("creates with POST including the clientId", async () => {
    const onSaved = vi.fn()
    render(<LocationFormDialog open onOpenChange={vi.fn()} clientId="c1" onSaved={onSaved} />)

    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Sede" } })
    fireEvent.click(screen.getByRole("button", { name: /salvar/i }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/admin/locations")
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toMatchObject({ name: "Sede", clientId: "c1" })
  })

  it("prefills and updates with PUT without sending clientId", async () => {
    const onSaved = vi.fn()
    render(<LocationFormDialog open onOpenChange={vi.fn()} clientId="c1" location={location} onSaved={onSaved} />)

    expect(screen.getByLabelText("Cidade")).toHaveValue("Itajaí")
    fireEvent.change(screen.getByLabelText("Endereço"), { target: { value: "Rua B" } })
    fireEvent.click(screen.getByRole("button", { name: /salvar/i }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/admin/locations/l1")
    expect(init.method).toBe("PUT")
    const body = JSON.parse(init.body)
    expect(body.address).toBe("Rua B")
    expect(body).not.toHaveProperty("clientId")
  })
})

describe("LocationFormDialog saved location", () => {
  it("passes the saved location id to onSaved", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ _id: "new-loc", name: "Sede" }) })
    const onSaved = vi.fn()
    render(<LocationFormDialog open onOpenChange={vi.fn()} clientId="c1" onSaved={onSaved} />)

    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Sede" } })
    fireEvent.click(screen.getByRole("button", { name: /salvar/i }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ _id: "new-loc" }))
  })
})
