import { readFileSync } from "node:fs"
import path from "node:path"

export function loadBrowserScript(
  relativePath: string,
  win: Record<string, unknown> = {},
): Record<string, any> {
  const source = readFileSync(path.resolve(relativePath), "utf8")
  new Function("window", source)(win)
  return win
}
