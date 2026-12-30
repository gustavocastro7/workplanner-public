const KNOWN_STATES = new Set([
  "running",
  "exited",
  "created",
  "restarting",
  "paused",
  "dead",
])
const KNOWN_HEALTH = new Set(["healthy", "unhealthy", "starting"])

export function parsePsOutput(text) {
  const trimmed = (text ?? "").trim()
  if (!trimmed) return []
  if (trimmed.startsWith("[")) return JSON.parse(trimmed)
  return trimmed
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line))
}

function formatPorts(publishers) {
  if (!Array.isArray(publishers)) return []
  const seen = new Set()
  const out = []
  for (const p of publishers) {
    if (!p || !p.PublishedPort) continue
    const label = `${p.PublishedPort}->${p.TargetPort}/${p.Protocol || "tcp"}`
    if (seen.has(label)) continue
    seen.add(label)
    out.push(label)
  }
  return out
}

function normalizeState(raw) {
  const state = String(raw ?? "").toLowerCase()
  return KNOWN_STATES.has(state) ? state : "unknown"
}

function normalizeHealth(raw) {
  const health = String(raw ?? "").toLowerCase()
  return KNOWN_HEALTH.has(health) ? health : "none"
}

export function buildStatus({ psOutput, configServices, collectedAt }) {
  const rows = parsePsOutput(psOutput)
  const byService = new Map(rows.map((row) => [row.Service ?? row.Name, row]))
  const names = [...new Set([...configServices, ...byService.keys()])]
  const services = names.map((name) => {
    const row = byService.get(name)
    if (!row) {
      return { name, state: "not created", health: "none", ports: [], image: null }
    }
    return {
      name,
      state: normalizeState(row.State),
      health: normalizeHealth(row.Health),
      ports: formatPorts(row.Publishers),
      image: row.Image ?? null,
    }
  })
  return { collectedAt, docker: "available", services }
}

export function buildUnavailable({ configServices, collectedAt, reason }) {
  return {
    collectedAt,
    docker: "unavailable",
    reason,
    services: configServices.map((name) => ({
      name,
      state: "unknown",
      health: "none",
      ports: [],
      image: null,
    })),
  }
}
