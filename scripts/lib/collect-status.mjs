import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { writeFile } from "node:fs/promises"
import path from "node:path"
import { buildStatus, buildUnavailable } from "./docker-status.mjs"

const run = promisify(execFile)
const FALLBACK_SERVICES = ["app", "mongo", "mailhog"]

async function compose(args, cwd) {
  const { stdout } = await run("docker", ["compose", ...args], {
    cwd,
    timeout: 10_000,
    windowsHide: true,
    maxBuffer: 5 * 1024 * 1024,
  })
  return stdout
}

export async function collectStatus({ cwd, now = () => new Date() }) {
  const collectedAt = now().toISOString()
  try {
    const [servicesOut, psOut] = await Promise.all([
      compose(["config", "--services"], cwd),
      compose(["ps", "--all", "--format", "json"], cwd),
    ])
    const configServices = servicesOut
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
    return buildStatus({ psOutput: psOut, configServices, collectedAt })
  } catch (err) {
    const reason = err instanceof Error ? err.message.split("\n")[0] : "docker error"
    return buildUnavailable({
      configServices: FALLBACK_SERVICES,
      collectedAt,
      reason,
    })
  }
}

export async function writeSnapshot(status, htmlDir) {
  const body = `window.DOCS_STATUS = ${JSON.stringify(status, null, 2)};\n`
  await writeFile(path.join(htmlDir, "status.js"), body, "utf8")
}
