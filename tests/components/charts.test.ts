// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from "vitest"
import fs from "node:fs"
import path from "node:path"

beforeAll(() => {
  // charts.js calls `new ResizeObserver(...)`; the global test mock in tests/setup.ts
  // is an arrow-function implementation and isn't constructible.
  class StubResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = StubResizeObserver as unknown as typeof ResizeObserver

  const src = fs.readFileSync(path.join(process.cwd(), "public/charts.js"), "utf8")
  window.eval(src)
})

function mountChart() {
  const el = document.createElement("div")
  Object.defineProperty(el, "clientWidth", { value: 600, configurable: true })
  Object.defineProperty(el, "clientHeight", { value: 280, configurable: true })
  document.body.appendChild(el)
  return el
}

describe("Charts.line", () => {
  it("does not throw when the series has no data points and fill is enabled", () => {
    const el = mountChart()
    expect(() =>
      (window as any).Charts.line(el, {
        labels: [],
        series: [{ name: "Receita", values: [], colour: "red" }],
        height: 280,
        fill: true,
        today: -1,
        todayLabel: "Mês atual",
      })
    ).not.toThrow()
  })

  it("still renders the filled area when the series has data", () => {
    const el = mountChart()
    ;(window as any).Charts.line(el, {
      labels: ["Mai/2026", "Jun/2026", "Jul/2026"],
      series: [{ name: "Receita", values: [100, 200, 150], colour: "red" }],
      height: 280,
      fill: true,
      today: 2,
      todayLabel: "Mês atual",
    })
    expect(el.querySelector('path[fill="red"]')).not.toBeNull()
  })
})
