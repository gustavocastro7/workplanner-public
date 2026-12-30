// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent, within } from "@testing-library/react"
import { ItemsEditor } from "@/components/service-fact/items-editor"
import type { FactItemDraft } from "@/components/service-fact/types"

const services = [
  { id: "s1", name: "Limpeza", defaultPrice: 100 },
  { id: "s2", name: "Jardinagem", defaultPrice: 50 },
]

function row(overrides: Partial<FactItemDraft> = {}): FactItemDraft {
  return { key: "k1", serviceId: "", quantity: 1, unitPrice: 0, discount: 0, providerPayment: 0, ...overrides }
}

describe("ItemsEditor", () => {
  it("adds an empty item row when the add button is clicked", () => {
    const onChange = vi.fn()
    render(<ItemsEditor value={[]} services={services} onChange={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: /adicionar serviço/i }))
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ serviceId: "", quantity: 1, unitPrice: 0, discount: 0, providerPayment: 0 })])
  })

  it("appends to existing rows", () => {
    const onChange = vi.fn()
    render(<ItemsEditor value={[row()]} services={services} onChange={onChange} />)
    fireEvent.click(screen.getByRole("button", { name: /adicionar serviço/i }))
    const next = onChange.mock.calls[0]![0] as FactItemDraft[]
    expect(next).toHaveLength(2)
    expect(next[1]!.key).not.toBe("k1")
  })

  it("removes a row", () => {
    const onChange = vi.fn()
    render(<ItemsEditor value={[row({ key: "a" }), row({ key: "b" })]} services={services} onChange={onChange} />)
    fireEvent.click(screen.getAllByRole("button", { name: /remover item/i })[0]!)
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ key: "b" })])
  })

  it("does not allow removing the last row", () => {
    render(<ItemsEditor value={[row()]} services={services} onChange={vi.fn()} />)
    expect((screen.getByRole("button", { name: /remover item/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  it("prefills unitPrice with the service default price on service choice", () => {
    const onChange = vi.fn()
    render(<ItemsEditor value={[row()]} services={services} onChange={onChange} />)
    fireEvent.change(screen.getByLabelText(/^serviço$/i), { target: { value: "s1" } })
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ serviceId: "s1", unitPrice: 100 })])
  })

  it("prefers the client specific price over the default price", () => {
    const onChange = vi.fn()
    render(<ItemsEditor value={[row()]} services={services} clientPrices={{ s2: 42 }} onChange={onChange} />)
    fireEvent.change(screen.getByLabelText(/^serviço$/i), { target: { value: "s2" } })
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ serviceId: "s2", unitPrice: 42 })])
  })

  it("keeps the provider payment when the service changes", () => {
    const onChange = vi.fn()
    render(<ItemsEditor value={[row({ providerPayment: 30 })]} services={services} onChange={onChange} />)
    fireEvent.change(screen.getByLabelText(/^serviço$/i), { target: { value: "s1" } })
    expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ providerPayment: 30 })])
  })

  it("labels provider payment as the line total", () => {
    render(<ItemsEditor value={[row()]} services={services} onChange={vi.fn()} />)
    expect(screen.getByLabelText(/valor ao provedor \(total da linha\)/i)).toBeTruthy()
  })

  it("edits quantity, unit price, discount and provider payment", () => {
    const onChange = vi.fn()
    render(<ItemsEditor value={[row({ serviceId: "s1", unitPrice: 100 })]} services={services} onChange={onChange} />)
    fireEvent.change(screen.getByLabelText(/quantidade/i), { target: { value: "3" } })
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ quantity: 3 })])
    fireEvent.change(screen.getByLabelText(/preço unitário/i), { target: { value: "20.5" } })
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ unitPrice: 20.5 })])
    fireEvent.change(screen.getByLabelText(/desconto/i), { target: { value: "5" } })
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ discount: 5 })])
    fireEvent.change(screen.getByLabelText(/valor ao provedor/i), { target: { value: "12" } })
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ providerPayment: 12 })])
  })

  it("shows validation messages for invalid rows", () => {
    render(<ItemsEditor value={[row({ serviceId: "s1", quantity: 0, unitPrice: 10, discount: 50 })]} services={services} onChange={vi.fn()} />)
    const alerts = screen.getAllByRole("alert").map((el) => el.textContent)
    expect(alerts.join(" ")).toMatch(/quantidade mínima é 1/i)
    expect(alerts.join(" ")).toMatch(/desconto não pode exceder/i)
  })

  it("asks for a service only after errors are requested", () => {
    const { rerender } = render(<ItemsEditor value={[row()]} services={services} onChange={vi.fn()} />)
    expect(screen.queryByText(/selecione um serviço/i)).toBeNull()
    rerender(<ItemsEditor value={[row()]} services={services} onChange={vi.fn()} showErrors />)
    expect(within(screen.getByRole("alert")).getByText(/selecione um serviço/i)).toBeTruthy()
  })

  it("asks for at least one item when empty", () => {
    render(<ItemsEditor value={[]} services={services} onChange={vi.fn()} />)
    expect(screen.getByText(/ao menos um serviço/i)).toBeTruthy()
  })
})
