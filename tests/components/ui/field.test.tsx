// @vitest-environment jsdom
import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"

import { Field, FieldLabel } from "@/components/ui/field"

describe("Field", () => {
  it("associates the label with its control", () => {
    render(
      <Field label="Nome" htmlFor="x-name">
        <input id="x-name" />
      </Field>
    )

    expect(screen.getByLabelText("Nome")).toHaveAttribute("id", "x-name")
  })
})

describe("Field marks", () => {
  it("marks a required field", () => {
    render(
      <Field label="Nome" htmlFor="r-name" required>
        <input id="r-name" />
      </Field>
    )

    const label = document.querySelector('label[for="r-name"]')
    expect(label).toHaveAttribute("data-required", "true")
    expect(label).not.toHaveAttribute("data-optional")
    expect(screen.getByLabelText("Nome")).toHaveAttribute("id", "r-name")
  })

  it("marks an optional field by default", () => {
    render(
      <Field label="Notas" htmlFor="o-notes">
        <input id="o-notes" />
      </Field>
    )

    expect(document.querySelector('label[for="o-notes"]')).toHaveAttribute("data-optional", "true")
  })

  it("FieldLabel renders the same marks without a wrapper", () => {
    render(
      <>
        <FieldLabel htmlFor="f-date" required>
          Data
        </FieldLabel>
        <input id="f-date" />
      </>
    )

    expect(document.querySelector('label[for="f-date"]')).toHaveAttribute("data-required", "true")
  })
})
