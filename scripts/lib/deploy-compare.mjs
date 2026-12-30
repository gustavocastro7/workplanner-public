import { compare } from "./semver.mjs"

const MIN_COMMIT_PREFIX = 7

function sameCommit(a, b) {
  if (!a || !b) return false
  const length = Math.min(a.length, b.length)
  return length >= MIN_COMMIT_PREFIX && a.slice(0, length) === b.slice(0, length)
}

export function compareDeploy(local, deployed) {
  if (!deployed || !deployed.reachable) {
    return { state: "unknown", reason: "produção inacessível" }
  }
  if (!deployed.version) {
    return { state: "unknown", reason: "produção sem versão no /api/health (build antigo)" }
  }
  if (!local.commit) {
    return { state: "unknown", reason: "git local indisponível" }
  }

  let order
  try {
    order = compare(deployed.version, local.version)
  } catch {
    return { state: "unknown", reason: `versão de produção inválida: ${deployed.version}` }
  }

  if (order < 0) {
    return { state: "outdated", reason: `produção v${deployed.version}, local v${local.version}` }
  }
  if (order > 0) {
    return { state: "ahead", reason: `produção v${deployed.version} à frente do local v${local.version}` }
  }
  if (!deployed.commit) {
    return { state: "unknown", reason: "produção sem commit no /api/health" }
  }
  if (sameCommit(local.commit, deployed.commit)) {
    return { state: "current", reason: `v${local.version} @ ${local.commit.slice(0, 7)}` }
  }
  return { state: "outdated", reason: `commits depois da release v${local.version}` }
}
