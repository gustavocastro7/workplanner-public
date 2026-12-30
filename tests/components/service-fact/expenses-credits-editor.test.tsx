// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import { ExpensesCreditsEditor } from "@/components/service-fact/expenses-credits-editor"
import type { FactCreditDraft, FactExpenseDraft, FactItemDraft } from "@/components/service-fact/types"

const services = [{ id: "s1", name: "Limpeza", defaultPrice: 100 }]
const items: FactItemDraft[] = [
  { key: "i1", serviceId: "s1", quantity: 1, unitPrice: 100, discount: 0, providerPayment: 0 },
]

function expense(overrides: Partial<FactExpenseDraft> = {}): FactExpenseDraft {
  return { key: "e1", description: "Material", amount: 10, category: "", serviceItemId: "", ...overrides }
}

function credit(overrides: Partial<FactCreditDraft> = {}): FactCreditDraft {
  return { key: "c1", description: "Cortesia", amount: 5, ...overrides }
}

function setup(props: Partial<React.ComponentProps<typeof ExpensesCreditsEditor>> = {}) {
  const onExpensesChange = vi.fn()
  const onCreditsChange = vi.fn()
  render(
    <ExpensesCreditsEditor
      expenses={[]}
      credits={[]}
      items={items}
      services={services}
      onExpensesChange={onExpensesChange}
      onCreditsChange={onCreditsChange}
      {...props}
    />
  )
  return { onExpensesChange, onCreditsChange }
}

describe("ExpensesCreditsEditor", () => {
  it("adds an expense", () => {
    const { onExpensesChange } = setup()
    fireEvent.click(screen.getByRole("button", { name: /adicionar despesa/i }))
    expect(onExpensesChange).toHaveBeenCalledWith([expect.objectContaining({ description: "", amount: 0, serviceItemId: "" })])
  })

  it("adds a credit", () => {
    const { onCreditsChange } = setup()
    fireEvent.click(screen.getByRole("button", { name: /adicionar crédito/i }))
    expect(onCreditsChange).toHaveBeenCalledWith([expect.objectContaining({ description: "", amount: 0 })])
  })

  it("removes an expense and a credit", () => {
    const { onExpensesChange, onCreditsChange } = setup({ expenses: [expense()], credits: [credit()] })
    fireEvent.click(screen.getByRole("button", { name: /remover despesa 1/i }))
    expect(onExpensesChange).toHaveBeenCalledWith([])
    fireEvent.click(screen.getByRole("button", { name: /remover crédito 1/i }))
    expect(onCreditsChange).toHaveBeenCalledWith([])
  })

  it("edits expense fields including the optional item link", () => {
    const { onExpensesChange } = setup({ expenses: [expense()] })
    fireEvent.change(screen.getByLabelText(/descrição da despesa/i), { target: { value: "Produtos" } })
    expect(onExpensesChange).toHaveBeenLastCalledWith([expect.objectContaining({ description: "Produtos" })])
    fireEvent.change(screen.getByLabelText(/valor da despesa/i), { target: { value: "12.5" } })
    expect(onExpensesChange).toHaveBeenLastCalledWith([expect.objectContaining({ amount: 12.5 })])
    fireEvent.change(screen.getByLabelText(/categoria da despesa/i), { target: { value: "material" } })
    expect(onExpensesChange).toHaveBeenLastCalledWith([expect.objectContaining({ category: "material" })])
    fireEvent.change(screen.getByLabelText(/item da despesa/i), { target: { value: "i1" } })
    expect(onExpensesChange).toHaveBeenLastCalledWith([expect.objectContaining({ serviceItemId: "i1" })])
  })

  it("lists the fact items as options and keeps the link optional", () => {
    setup({ expenses: [expense()] })
    const select = screen.getByLabelText(/item da despesa/i) as HTMLSelectElement
    expect(Array.from(select.options).map((o) => o.textContent)).toEqual(["Fato inteiro (sem item)", "Item 1 — Limpeza"])
    expect(select.value).toBe("")
  })

  it("edits credit fields", () => {
    const { onCreditsChange } = setup({ credits: [credit()] })
    fireEvent.change(screen.getByLabelText(/descrição do crédito/i), { target: { value: "Desconto fidelidade" } })
    expect(onCreditsChange).toHaveBeenLastCalledWith([expect.objectContaining({ description: "Desconto fidelidade" })])
    fireEvent.change(screen.getByLabelText(/valor do crédito/i), { target: { value: "20" } })
    expect(onCreditsChange).toHaveBeenLastCalledWith([expect.objectContaining({ amount: 20 })])
  })

  it("shows validation messages for empty descriptions and negative amounts", () => {
    setup({
      expenses: [expense({ description: "", amount: -1 })],
      credits: [credit({ description: "", amount: -2 })],
      showErrors: true,
    })
    const text = screen
      .getAllByRole("alert")
      .map((el) => el.textContent)
      .join(" ")
    expect(text).toMatch(/informe a descrição da despesa/i)
    expect(text).toMatch(/valor da despesa não pode ser negativo/i)
    expect(text).toMatch(/informe a descrição do crédito/i)
    expect(text).toMatch(/valor do crédito não pode ser negativo/i)
  })

  it("hides the empty-description message until errors are requested", () => {
    setup({ expenses: [expense({ description: "" })] })
    expect(screen.queryByText(/informe a descrição/i)).toBeNull()
  })

  it("locks only the credits section when creditsDisabled is set", () => {
    setup({ expenses: [expense()], credits: [credit()], creditsDisabled: true })
    expect(screen.getByLabelText(/descrição do crédito/i)).toBeDisabled()
    expect(screen.getByRole("button", { name: /adicionar crédito/i })).toBeDisabled()
    expect(screen.getByRole("button", { name: /remover crédito 1/i })).toBeDisabled()
    expect(screen.getByLabelText(/descrição da despesa/i)).toBeEnabled()
    expect(screen.getByRole("button", { name: /adicionar despesa/i })).toBeEnabled()
  })
})
