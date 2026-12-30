import http from "node:http"
import { randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { collectStatus, writeSnapshot } from "./lib/collect-status.mjs"
import { collectDeploy } from "./lib/collect-deploy.mjs"
import { resolveStaticPath } from "./lib/static-path.mjs"
import { checkResetRequest } from "./lib/reset-guard.mjs"
import { runLocalReset } from "./lib/run-local-reset.mjs"
import { createSingleFlight } from "./lib/single-flight.mjs"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const htmlDir = path.join(repoRoot, "docs", "html")
const PORT = Number(process.env.DOCS_PORT ?? 4210)
const HOST = "127.0.0.1"
const DEPLOY_URL = process.env.DOCS_DEPLOY_URL ?? "https://workplanner.example.com"
const TOKEN = randomBytes(24).toString("hex")

const resetFlight = createSingleFlight()

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
}

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" })
  res.end(body)
}

function sendJson(res, status, payload) {
  send(res, status, JSON.stringify(payload), MIME[".json"])
}

async function handleReset(req, res) {
  const guard = checkResetRequest({ method: req.method, headers: req.headers, token: TOKEN, port: PORT })
  if (!guard.ok) return sendJson(res, guard.status, { ok: false, error: guard.error })

  const outcome = await resetFlight.run(async () => {
    const status = await collectStatus({ cwd: repoRoot })
    const mongo = status.services.find((s) => s.name === "mongo")
    if (!mongo || mongo.state !== "running") {
      return { status: 409, body: { ok: false, error: "The mongo container is not running (docker compose up -d mongo)" } }
    }
    const result = await runLocalReset(repoRoot)
    return { status: result.ok ? 200 : 500, body: result }
  }).catch((error) => ({
    busy: false,
    value: { status: 500, body: { ok: false, error: error instanceof Error ? error.message : "reset failed" } },
  }))

  if (outcome.busy) return sendJson(res, 409, { ok: false, error: "A reset is already running" })
  return sendJson(res, outcome.value.status, outcome.value.body)
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${HOST}`)

  if (url.pathname === "/db/reset-local") return handleReset(req, res)
  if (req.method !== "GET") return send(res, 405, "Method Not Allowed")

  if (url.pathname === "/status") {
    const status = await collectStatus({ cwd: repoRoot })
    writeSnapshot(status, htmlDir).catch(() => {})
    return sendJson(res, 200, status)
  }

  if (url.pathname === "/deploy") {
    return sendJson(res, 200, await collectDeploy({ cwd: repoRoot, url: DEPLOY_URL }))
  }

  const file = resolveStaticPath(htmlDir, url.pathname)
  if (!file) return send(res, 404, "Not Found")
  try {
    let data = await readFile(file)
    if (path.basename(file) === "index.html") {
      data = Buffer.from(data.toString("utf8").replace("__DOCS_TOKEN__", TOKEN), "utf8")
    }
    return send(res, 200, data, MIME[path.extname(file)] ?? "application/octet-stream")
  } catch {
    return send(res, 404, "Not Found")
  }
})

server.listen(PORT, HOST, () => {
  console.log(`Docs: http://${HOST}:${PORT}  (status refresh: /status)`)
})
