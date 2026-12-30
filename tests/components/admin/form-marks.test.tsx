// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest"
import { render } from "@testing-library/react"

import { ClientFormDialog } from "@/components/admin/client-form-dialog"
import { LocationFormDialog } from "@/components/admin/location-form-dialog"
import { ServiceFormDialog } from "@/components/admin/service-form-dialog"

vi.mock("@/components/ui/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }))

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverStub)

const categories = [{ _id: "k1", name: "Jardinagem" }]

function mark(htmlFor: string) {
  return document.querySelector(`label[for="${htmlFor}"]`)
}

describe("form marks", () => {
  it("client: name is required, other fields optional", () => {
    render(<ClientFormDialog open onOpenChange={vi.fn()} onSaved={vi.fn()} />)

    expect(mark("client-name")).toHaveAttribute("data-required", "true")
    expect(mark("client-email")).toHaveAttribute("data-optional", "true")
    expect(mark("client-phone")).toHaveAttribute("data-optional", "true")
  })

  it("location: name is required, other fields optional", () => {
    render(<LocationFormDialog open onOpenChange={vi.fn()} clientId="c1" onSaved={vi.fn()} />)

    expect(mark("loc-name")).toHaveAttribute("data-required", "true")
    expect(mark("loc-address")).toHaveAttribute("data-optional", "true")
  })

  it("service: name, category, duration and price are required; description optional", () => {
    render(<ServiceFormDialog open onOpenChange={vi.fn()} categories={categories} onSaved={vi.fn()} />)

    for (const id of ["svc-name", "svc-category", "svc-duration", "svc-price"]) {
      expect(mark(id)).toHaveAttribute("data-required", "true")
    }
    expect(mark("svc-description")).toHaveAttribute("data-optional", "true")
  })
})
