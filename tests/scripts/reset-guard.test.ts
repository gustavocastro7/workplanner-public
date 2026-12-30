import { describe, it, expect } from "vitest"
import { checkResetRequest } from "../../scripts/lib/reset-guard.mjs"

const PORT = 4210
const TOKEN = "t0k3n"
const good = {
  method: "POST",
  token: TOKEN,
  port: PORT,
  headers: { host: "127.0.0.1:4210", origin: "http://127.0.0.1:4210", "x-docs-token": TOKEN },
}

describe("checkResetRequest", () => {
  it("accepts a same-origin POST with the token", () => {
    expect(checkResetRequest(good)).toEqual({ ok: true })
  })

  it("rejects any method other than POST with 405", () => {
    expect(checkResetRequest({ ...good, method: "GET" })).toMatchObject({ ok: false, status: 405 })
  })

  it("rejects a foreign Origin with 403", () => {
    const r = checkResetRequest({ ...good, headers: { ...good.headers, origin: "https://evil.example" } })
    expect(r).toMatchObject({ ok: false, status: 403 })
  })

  it("rejects a missing Origin with 403", () => {
    const { origin: _origin, ...headers } = good.headers
    expect(checkResetRequest({ ...good, headers })).toMatchObject({ ok: false, status: 403 })
  })

  it("rejects a rebinding Host with 403", () => {
    const r = checkResetRequest({ ...good, headers: { ...good.headers, host: "evil.example:4210" } })
    expect(r).toMatchObject({ ok: false, status: 403 })
  })

  it("rejects a missing or wrong token with 403", () => {
    const { "x-docs-token": _t, ...headers } = good.headers
    expect(checkResetRequest({ ...good, headers })).toMatchObject({ ok: false, status: 403 })
    expect(checkResetRequest({ ...good, headers: { ...good.headers, "x-docs-token": "nope" } })).toMatchObject({ ok: false, status: 403 })
  })

  it("rejects when the server has no token configured", () => {
    expect(checkResetRequest({ ...good, token: "" })).toMatchObject({ ok: false, status: 403 })
  })
})
