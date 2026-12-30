import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { compareDeploy } from "./deploy-compare.mjs"

const run = promisify(execFile)

function defaultRunGit(cwd) {
  return async (args) => {
    const { stdout } = await run("git", args, { cwd, timeout: 10_000, windowsHide: true })
    return stdout
  }
}

function defaultReadPackage(cwd) {
  return async () => JSON.parse(await readFile(path.join(cwd, "package.json"), "utf8"))
}

async function tryGit(runGit, args) {
  try {
    return (await runGit(args)).trim()
  } catch {
    return null
  }
}

async function readDeployed(fetchImpl, url) {
  try {
    const response = await fetchImpl(`${url.replace(/\/+$/, "")}/api/health`, {
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    })
    const body = await response.json()
    return {
      reachable: true,
      version: typeof body.version === "string" ? body.version : null,
      commit: typeof body.commit === "string" ? body.commit : null,
    }
  } catch {
    return { reachable: false, version: null, commit: null }
  }
}

export async function collectDeploy({
  cwd,
  url,
  runGit = defaultRunGit(cwd),
  readPackage = defaultReadPackage(cwd),
  fetchImpl = fetch,
  now = () => new Date(),
}) {
  const [pkg, commit, tag, porcelain, deployed] = await Promise.all([
    readPackage(),
    tryGit(runGit, ["rev-parse", "HEAD"]),
    tryGit(runGit, ["describe", "--tags", "--abbrev=0"]),
    tryGit(runGit, ["status", "--porcelain"]),
    readDeployed(fetchImpl, url),
  ])

  const local = {
    version: pkg.version,
    commit: commit || null,
    tag: tag || null,
    dirty: Boolean(porcelain),
  }
  const { state, reason } = compareDeploy(local, deployed)
  return { local, deployed, state, reason, checkedAt: now().toISOString() }
}
