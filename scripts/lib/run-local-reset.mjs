import { execFile } from "node:child_process"

export function runLocalReset(repoRoot) {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      ["scripts/db-reset.mjs", "--target=local", "--yes"],
      { cwd: repoRoot, timeout: 120_000, windowsHide: true, maxBuffer: 5 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const output = `${stdout}${stderr}`.trim()
        resolve({ ok: !error, output })
      },
    )
  })
}
