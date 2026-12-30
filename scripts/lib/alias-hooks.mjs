import { existsSync, statSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "src")
const CANDIDATES = ["", ".ts", ".tsx", "/index.ts"]

function resolveAlias(specifier) {
  const base = path.join(srcDir, specifier.slice(2))
  for (const suffix of CANDIDATES) {
    const file = base + suffix
    if (existsSync(file) && statSync(file).isFile()) return pathToFileURL(file).href
  }
  return null
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("@/")) {
    const url = resolveAlias(specifier)
    if (url) return nextResolve(url, context)
  }
  return nextResolve(specifier, context)
}
