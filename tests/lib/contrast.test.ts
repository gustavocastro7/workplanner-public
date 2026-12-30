import { describe, it, expect } from "vitest"
import { readFileSync } from "node:fs"
import path from "node:path"

const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8")
const rootBlock = /:root\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? ""
const tokens: Record<string, string> = {}
for (const [, name, value] of rootBlock.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
  tokens[name] = value.trim()
}

function luminance(hex: string) {
  const channel = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [r, g, b] = channel.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function ratio(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const PAIRS: [string, string][] = [
  ["text", "ground"], ["text", "surface"], ["text", "sidebar"], ["text", "active"],
  ["muted", "ground"], ["muted", "surface"], ["muted", "sidebar"], ["muted", "raised"],
  ["faint", "ground"], ["faint", "surface"], ["faint", "sidebar"], ["faint", "raised"], ["muted", "active"],
  ["accent", "ground"], ["accent", "surface"], ["accent", "sidebar"],
  ["primary-ink", "primary"],
  ["positive", "surface"], ["negative", "surface"], ["warning", "surface"],
  ["pill-positive-ink", "pill-positive-bg"], ["pill-negative-ink", "pill-negative-bg"],
  ["pill-warning-ink", "pill-warning-bg"], ["pill-neutral-ink", "pill-neutral-bg"],
]

describe("dark theme tokens", () => {
  it("defines the agreed palette", () => {
    expect(tokens["ground"]).toBe("#1c2128")
    expect(tokens["sidebar"]).toBe("#161b22")
    expect(tokens["surface"]).toBe("#232a33")
    expect(tokens["accent"]).toBe("#5a93ff")
  })

  it.each(PAIRS)("%s on %s has contrast >= 4.5", (fg, bg) => {
    expect(tokens[fg], `missing --${fg}`).toMatch(/^#[0-9a-f]{6}$/i)
    expect(tokens[bg], `missing --${bg}`).toMatch(/^#[0-9a-f]{6}$/i)
    expect(ratio(tokens[fg], tokens[bg])).toBeGreaterThanOrEqual(4.5)
  })

  it("no longer ships the old true-black dark override", () => {
    expect(css).not.toContain(':root[data-theme="dark"]')
  })
})
