import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it, expect } from "vitest"

const TAILWIND_UTILITIES = new Set([
  "block", "inline", "inline-block", "inline-flex", "inline-grid", "flex", "grid", "contents", "table", "hidden",
  "container", "static", "fixed", "absolute", "relative", "sticky", "visible", "invisible", "collapse",
  "truncate", "underline", "uppercase", "lowercase", "capitalize", "italic", "border", "shadow", "ring",
  "outline", "rounded", "transition", "transform", "filter", "blur", "resize", "grow", "shrink", "sr-only",
  "overflow-hidden", "overflow-auto",
])

function classNamesIn(css: string): Set<string> {
  const stripped = css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/url\([^)]*\)/g, "")
    .replace(/"[^"]*"|'[^']*'/g, "")
    .replace(/\{[^{}]*\}/g, "{}")
  const names = new Set<string>()
  for (const match of stripped.matchAll(/(?<![\w-])\.([a-z][\w-]*)/g)) names.add(match[1]!)
  return names
}

describe("globals.css", () => {
  it("does not define classes named like Tailwind utilities", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8")
    const collisions = [...classNamesIn(css)].filter((name) => TAILWIND_UTILITIES.has(name)).sort()

    expect(collisions).toEqual([])
  })
})
