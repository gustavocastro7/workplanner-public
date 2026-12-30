import { describe, it, expect } from "vitest"
import { collectDeploy } from "../../scripts/lib/collect-deploy.mjs"

const NOW = () => new Date("2026-11-12T12:00:00.000Z")

function fakeGit(map: Record<string, string>) {
  return async (args: string[]) => {
    const key = args.join(" ")
    if (key in map) return map[key]
    throw new Error(`git ${key} failed`)
  }
}

const gitOk = fakeGit({
  "rev-parse HEAD": "abc1234def5678abc1234def5678abc1234def56\n",
  "describe --tags --abbrev=0": "v0.2.0\n",
  "status --porcelain": " M src/x.ts\n",
})

const readPackage = async () => ({ version: "0.2.0" })

function jsonResponse(status: number, body: unknown) {
  return { status, json: async () => body } as Response
}

describe("collectDeploy", () => {
  it("combines local git/package data with the deployed health", async () => {
    const info = await collectDeploy({
      cwd: ".",
      url: "https://prod.example",
      runGit: gitOk,
      readPackage,
      now: NOW,
      fetchImpl: async (url) => {
        expect(String(url)).toBe("https://prod.example/api/health")
        return jsonResponse(200, { status: "ok", version: "0.2.0", commit: "abc1234def5678abc1234def5678abc1234def56" })
      },
    })
    expect(info.local).toEqual({
      version: "0.2.0",
      commit: "abc1234def5678abc1234def5678abc1234def56",
      tag: "v0.2.0",
      dirty: true,
    })
    expect(info.deployed).toEqual({
      reachable: true,
      version: "0.2.0",
      commit: "abc1234def5678abc1234def5678abc1234def56",
    })
    expect(info.state).toBe("current")
    expect(info.checkedAt).toBe("2026-11-12T12:00:00.000Z")
  })

  it("still reads a 503 health body (database down) as reachable", async () => {
    const info = await collectDeploy({
      cwd: ".", url: "https://prod.example", runGit: gitOk, readPackage, now: NOW,
      fetchImpl: async () => jsonResponse(503, { status: "error", version: "0.2.0", commit: "abc1234" }),
    })
    expect(info.deployed.reachable).toBe(true)
    expect(info.state).toBe("current")
  })

  it("marks production unreachable when fetch throws", async () => {
    const info = await collectDeploy({
      cwd: ".", url: "https://prod.example", runGit: gitOk, readPackage, now: NOW,
      fetchImpl: async () => { throw new Error("ENOTFOUND") },
    })
    expect(info.deployed.reachable).toBe(false)
    expect(info.state).toBe("unknown")
  })

  it("marks production unreachable on a non-JSON response", async () => {
    const info = await collectDeploy({
      cwd: ".", url: "https://prod.example", runGit: gitOk, readPackage, now: NOW,
      fetchImpl: async () => ({ status: 200, json: async () => { throw new Error("not json") } }) as unknown as Response,
    })
    expect(info.deployed.reachable).toBe(false)
  })

  it("tolerates missing git data (no tag, git failing)", async () => {
    const info = await collectDeploy({
      cwd: ".", url: "https://prod.example", readPackage, now: NOW,
      runGit: fakeGit({}),
      fetchImpl: async () => jsonResponse(200, { version: "0.2.0", commit: "abc1234" }),
    })
    expect(info.local.commit).toBeNull()
    expect(info.local.tag).toBeNull()
    expect(info.local.dirty).toBe(false)
    expect(info.state).toBe("unknown")
  })

  it("strips a trailing slash from the production url", async () => {
    let seen = ""
    await collectDeploy({
      cwd: ".", url: "https://prod.example/", runGit: gitOk, readPackage, now: NOW,
      fetchImpl: async (u) => { seen = String(u); return jsonResponse(200, {}) },
    })
    expect(seen).toBe("https://prod.example/api/health")
  })
})
