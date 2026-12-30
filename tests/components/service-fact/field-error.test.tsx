// @vitest-environment jsdom
import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"

import { FieldError } from "@/components/service-fact/field-error"

describe("FieldError", () => {
  it("renders the message as an alert", () => {
    render(<FieldError id="err-client" message="Selecione o cliente." />)

    expect(screen.getByRole("alert")).toHaveTextContent("Selecione o cliente.")
    expect(screen.getByRole("alert")).toHaveAttribute("id", "err-client")
  })

  it("renders nothing without a message", () => {
    const { container } = render(<FieldError id="err-none" />)

    expect(container).toBeEmptyDOMElement()
  })
})
