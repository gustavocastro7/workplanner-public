// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"

import { FormDialog } from "@/components/ui/form-dialog"

describe("FormDialog", () => {
  it("renders the title and children and submits through onSubmit", () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    render(
      <FormDialog open onOpenChange={vi.fn()} title="Editar cliente" onSubmit={onSubmit} saving={false}>
        <input aria-label="Nome" />
      </FormDialog>
    )

    expect(screen.getByText("Editar cliente")).toBeInTheDocument()
    expect(screen.getByLabelText("Nome")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it("disables the button and shows progress while saving", () => {
    render(
      <FormDialog open onOpenChange={vi.fn()} title="T" onSubmit={vi.fn()} saving>
        <input aria-label="Nome" />
      </FormDialog>
    )

    expect(screen.getByRole("button", { name: "Salvando..." })).toBeDisabled()
  })

  it("uses a custom submit label", () => {
    render(
      <FormDialog open onOpenChange={vi.fn()} title="T" onSubmit={vi.fn()} saving={false} submitLabel="Criar">
        <input aria-label="Nome" />
      </FormDialog>
    )

    expect(screen.getByRole("button", { name: "Criar" })).toBeInTheDocument()
  })
})
