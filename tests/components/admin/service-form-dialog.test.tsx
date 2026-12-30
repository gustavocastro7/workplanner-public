// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

import { ServiceFormDialog, type ServiceRecord } from "@/components/admin/service-form-dialog"

const toast = vi.fn()
vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast }) }))

const fetchMock = vi.fn()
const categories = [{ _id: "k1", name: "Jardinagem" }]

const service: ServiceRecord = {
  _id: "s1",
  name: "Corte de grama",
  category: "Jardinagem",
  description: "",
  estimatedDuration: 45,
  defaultPrice: 80,
  isActive: true,
  requiresLocation: true,
}

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal("ResizeObserver", ResizeObserverStub)
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({}) })
  vi.stubGlobal("fetch", fetchMock)
})

describe("ServiceFormDialog", () => {
  it("prefills and updates with PUT in edit mode", async () => {
    const onSaved = vi.fn()
    render(
      <ServiceFormDialog open onOpenChange={vi.fn()} service={service} categories={categories} onSaved={onSaved} />
    )

    expect(screen.getByLabelText("Nome")).toHaveValue("Corte de grama")
    expect(screen.getByLabelText("Valor padrão (R$)")).toHaveValue(80)

    fireEvent.change(screen.getByLabelText("Valor padrão (R$)"), { target: { value: "95" } })
    fireEvent.click(screen.getByRole("button", { name: /salvar/i }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/admin/services/s1")
    expect(init.method).toBe("PUT")
    expect(JSON.parse(init.body)).toMatchObject({ name: "Corte de grama", defaultPrice: 95, isActive: true })
  })

  it("creates with POST and without isActive when no service is given", async () => {
    const onSaved = vi.fn()
    render(<ServiceFormDialog open onOpenChange={vi.fn()} categories={categories} onSaved={onSaved} />)

    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Poda" } })
    fireEvent.click(screen.getByRole("button", { name: /salvar/i }))

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/admin/services")
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).not.toHaveProperty("isActive")
  })

  it("surfaces the API error and does not call onSaved", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: "defaultPrice must not be negative" }) })
    const onSaved = vi.fn()
    render(
      <ServiceFormDialog open onOpenChange={vi.fn()} service={service} categories={categories} onSaved={onSaved} />
    )

    fireEvent.click(screen.getByRole("button", { name: /salvar/i }))

    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ variant: "destructive", title: "defaultPrice must not be negative" })
      )
    )
    expect(onSaved).not.toHaveBeenCalled()
  })

  it("does not save a cleared default price as zero", async () => {
    const onSaved = vi.fn()
    render(
      <ServiceFormDialog open onOpenChange={vi.fn()} service={service} categories={categories} onSaved={onSaved} />
    )

    fireEvent.change(screen.getByLabelText("Valor padrão (R$)"), { target: { value: "" } })
    expect(screen.getByLabelText("Valor padrão (R$)")).toHaveValue(null)
    fireEvent.submit(screen.getByRole("button", { name: /salvar/i }).closest("form")!)

    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" })))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it("does not save a cleared duration as zero", async () => {
    render(
      <ServiceFormDialog open onOpenChange={vi.fn()} service={service} categories={categories} onSaved={vi.fn()} />
    )

    fireEvent.change(screen.getByLabelText("Duração estimada (min)"), { target: { value: "" } })
    fireEvent.submit(screen.getByRole("button", { name: /salvar/i }).closest("form")!)

    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" })))
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
