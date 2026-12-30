// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

import { ClientFormDialog, type ClientRecord } from "@/components/admin/client-form-dialog"

const toast = vi.fn()
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast }) }))

const fetchMock = vi.fn()

const client: ClientRecord = {
  _id: "c1",
  name: "Maria",
  businessName: "Maria LTDA",
  document: "123",
  email: "m@x.co",
  phone: "9999",
  notes: "vip",
  status: "active",
}

beforeEach(() => {
  vi.clearAllMocks()
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) })
  vi.stubGlobal("fetch", fetchMock)
})

describe("ClientFormDialog", () => {
  it("creates with POST when no client is given", async () => {
    const onSaved = vi.fn()
    render(<ClientFormDialog open onOpenChange={vi.fn()} onSaved={onSaved} />)

    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Novo" } })
    fireEvent.click(screen.getByRole("button", { name: /salvar/i }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/admin/clients")
    expect(init.method).toBe("POST")
  })

  it("prefills the form and updates with PUT when a client is given", async () => {
    const onSaved = vi.fn()
    render(<ClientFormDialog open onOpenChange={vi.fn()} client={client} onSaved={onSaved} />)

    expect(screen.getByLabelText("Nome")).toHaveValue("Maria")
    expect(screen.getByLabelText("Email")).toHaveValue("m@x.co")

    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Maria Silva" } })
    fireEvent.click(screen.getByRole("button", { name: /salvar/i }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/admin/clients/c1")
    expect(init.method).toBe("PUT")
    expect(JSON.parse(init.body)).toMatchObject({ name: "Maria Silva", status: "active" })
  })

  it("shows the API error and keeps the dialog open", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: "Client not found" }) })
    const onSaved = vi.fn()
    const onOpenChange = vi.fn()
    render(<ClientFormDialog open onOpenChange={onOpenChange} client={client} onSaved={onSaved} />)

    fireEvent.click(screen.getByRole("button", { name: /salvar/i }))

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive", title: "Client not found" }))
    )
    expect(onSaved).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })
})
