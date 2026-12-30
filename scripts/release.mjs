import { execFileSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { releasePlan } from "./lib/semver.mjs"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const FILES = ["package.json", "package-lock.json"]

function git(...args) {
  return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim()
}

function fail(message) {
  console.error(`release aborted: ${message}`)
  process.exit(1)
}

function writeVersion(file, next) {
  const full = path.join(repoRoot, file)
  const raw = readFileSync(full, "utf8")
  const eol = raw.includes("\r\n") ? "\r\n" : "\n"
  const json = JSON.parse(raw)
  json.version = next
  if (json.packages && json.packages[""]) json.packages[""].version = next
  const out = JSON.stringify(json, null, 2).replace(/\n/g, eol) + eol
  writeFileSync(full, out, "utf8")
}

const kind = process.argv[2]
if (!kind) fail("usage: npm run release -- <patch|minor|major>")

if (git("rev-parse", "--abbrev-ref", "HEAD") !== "main") fail("releases are cut from main only")
if (git("status", "--porcelain", "--", ...FILES)) {
  fail("package.json or package-lock.json have uncommitted changes")
}

const current = JSON.parse(readFileSync(path.join(repoRoot, "package.json"), "utf8")).version
const plan = releasePlan({ current, kind })
if (git("tag", "--list", plan.tag)) fail(`tag ${plan.tag} already exists`)

for (const file of FILES) writeVersion(file, plan.next)
git("add", ...FILES)
git("commit", "-m", plan.message, "--", ...FILES)
git("tag", "-a", plan.tag, "-m", `Release ${plan.tag}`)

console.log(`Released ${plan.tag} (${current} -> ${plan.next}).`)
console.log("Deploy happens on push:  git push origin main --follow-tags")
