const PATTERN = /^(\d+)\.(\d+)\.(\d+)$/

export function parse(version) {
  const match = PATTERN.exec(String(version).trim())
  if (!match) throw new Error(`Invalid semver: "${version}" (expected MAJOR.MINOR.PATCH)`)
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

export function bump(version, kind) {
  const [major, minor, patch] = parse(version)
  if (kind === "major") return `${major + 1}.0.0`
  if (kind === "minor") return `${major}.${minor + 1}.0`
  if (kind === "patch") return `${major}.${minor}.${patch + 1}`
  throw new Error(`Unknown bump kind: "${kind}" (use patch, minor or major)`)
}

export function compare(a, b) {
  const pa = parse(a)
  const pb = parse(b)
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1
  }
  return 0
}

export function releasePlan({ current, kind }) {
  const next = bump(current, kind)
  return { next, tag: `v${next}`, message: `chore(release): v${next}` }
}
