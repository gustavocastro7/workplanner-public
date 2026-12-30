// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest"
import { render, screen } from "@testing-library/react"

vi.mock("@/lib/auth", () => ({ auth: vi.fn().mockResolvedValue(null) }))

import Page from "@/app/page"

describe("Home Page", () => {
  it("renders the heading", async () => {
    render(await Page())
    const heading = screen.getByRole("heading", { level: 1 })
    expect(heading.textContent).toBe("WorkPlanner")
  })

  it("renders a sign-in call to action", async () => {
    render(await Page())
    expect(screen.getByRole("link", { name: /entrar/i })).toBeTruthy()
  })
})
