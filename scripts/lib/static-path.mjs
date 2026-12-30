import path from "node:path"

export function resolveStaticPath(root, urlPath) {
  let decoded
  try {
    decoded = decodeURIComponent(String(urlPath).split("?")[0])
  } catch {
    return null
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return null
  const rel = decoded === "/" ? "/index.html" : decoded
  const rootResolved = path.resolve(root)
  const full = path.resolve(rootResolved, "." + rel)
  if (full !== rootResolved && !full.startsWith(rootResolved + path.sep)) {
    return null
  }
  return full
}
