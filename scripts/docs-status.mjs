import path from "node:path"
import { fileURLToPath } from "node:url"
import { collectStatus, writeSnapshot } from "./lib/collect-status.mjs"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const htmlDir = path.join(repoRoot, "docs", "html")

const status = await collectStatus({ cwd: repoRoot })
await writeSnapshot(status, htmlDir)
console.log(`status.js written (${status.docker}) at ${status.collectedAt}`)
for (const s of status.services) {
  console.log(`  ${s.name.padEnd(10)} ${s.state}${s.health !== "none" ? ` (${s.health})` : ""}`)
}
