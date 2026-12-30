import { describe, it, expect } from "vitest"
import {
  parsePsOutput,
  buildStatus,
  buildUnavailable,
} from "../../scripts/lib/docker-status.mjs"

const AT = "2026-11-12T10:00:00.000Z"

const appRow = {
  Service: "app",
  Name: "workplanner-app-1",
  State: "running",
  Health: "healthy",
  Image: "workplanner-app",
  Publishers: [
    { URL: "0.0.0.0", TargetPort: 4200, PublishedPort: 4200, Protocol: "tcp" },
    { URL: "::", TargetPort: 4200, PublishedPort: 4200, Protocol: "tcp" },
  ],
}
const mongoRow = {
  Service: "mongo",
  Name: "workplanner-mongo-1",
  State: "exited",
  Health: "",
  Image: "mongo:7",
  Publishers: [],
}

describe("parsePsOutput", () => {
  it("returns [] for empty output", () => {
    expect(parsePsOutput("")).toEqual([])
    expect(parsePsOutput("  \n ")).toEqual([])
  })

  it("parses NDJSON (one object per line)", () => {
    const text = JSON.stringify(appRow) + "\n" + JSON.stringify(mongoRow) + "\n"
    expect(parsePsOutput(text)).toHaveLength(2)
  })

  it("parses a JSON array", () => {
    const text = JSON.stringify([appRow, mongoRow])
    expect(parsePsOutput(text)).toHaveLength(2)
  })

  it("throws on a corrupted line", () => {
    expect(() => parsePsOutput('{"Service":"app"}\n{broken')).toThrow()
  })
})

describe("buildStatus", () => {
  it("marks services missing from ps as 'not created'", () => {
    const status = buildStatus({
      psOutput: "",
      configServices: ["app", "mongo", "mailhog"],
      collectedAt: AT,
    })
    expect(status.docker).toBe("available")
    expect(status.services.map((s) => s.state)).toEqual([
      "not created",
      "not created",
      "not created",
    ])
  })

  it("maps state, health, image and de-duplicated ports", () => {
    const status = buildStatus({
      psOutput: JSON.stringify(appRow),
      configServices: ["app"],
      collectedAt: AT,
    })
    expect(status.services[0]).toEqual({
      name: "app",
      state: "running",
      health: "healthy",
      ports: ["4200->4200/tcp"],
      image: "workplanner-app",
    })
  })

  it("treats empty Health as 'none' and unmapped State as 'unknown'", () => {
    const status = buildStatus({
      psOutput: JSON.stringify({ ...mongoRow, State: "removing" }),
      configServices: ["mongo"],
      collectedAt: AT,
    })
    expect(status.services[0]?.health).toBe("none")
    expect(status.services[0]?.state).toBe("unknown")
  })

  it("keeps configured order and appends services only seen in ps", () => {
    const orphan = { ...mongoRow, Service: "extra", State: "created" }
    const status = buildStatus({
      psOutput: [appRow, orphan].map((r) => JSON.stringify(r)).join("\n"),
      configServices: ["mongo", "app"],
      collectedAt: AT,
    })
    expect(status.services.map((s) => s.name)).toEqual(["mongo", "app", "extra"])
    expect(status.services[0]?.state).toBe("not created")
  })

  it("covers every documented state", () => {
    const states = ["running", "exited", "created", "restarting", "paused", "dead"]
    const rows = states.map((State, i) => ({ ...mongoRow, Service: `s${i}`, State }))
    const status = buildStatus({
      psOutput: rows.map((r) => JSON.stringify(r)).join("\n"),
      configServices: rows.map((r) => r.Service),
      collectedAt: AT,
    })
    expect(status.services.map((s) => s.state)).toEqual(states)
  })

  it("reports unhealthy and starting health", () => {
    const rows = [
      { ...appRow, Service: "a", Health: "unhealthy" },
      { ...appRow, Service: "b", Health: "starting" },
    ]
    const status = buildStatus({
      psOutput: rows.map((r) => JSON.stringify(r)).join("\n"),
      configServices: ["a", "b"],
      collectedAt: AT,
    })
    expect(status.services.map((s) => s.health)).toEqual(["unhealthy", "starting"])
  })
})

describe("buildUnavailable", () => {
  it("returns every service as unknown with the reason", () => {
    const status = buildUnavailable({
      configServices: ["app", "mongo"],
      collectedAt: AT,
      reason: "docker not found",
    })
    expect(status.docker).toBe("unavailable")
    expect(status.reason).toBe("docker not found")
    expect(status.services.every((s) => s.state === "unknown")).toBe(true)
  })
})
