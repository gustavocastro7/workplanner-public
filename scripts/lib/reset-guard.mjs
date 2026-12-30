export function checkResetRequest({ method, headers, token, port }) {
  if (method !== "POST") return { ok: false, status: 405, error: "Method Not Allowed" }
  if (headers["host"] !== `127.0.0.1:${port}`) return { ok: false, status: 403, error: "Forbidden host" }
  if (headers["origin"] !== `http://127.0.0.1:${port}`) return { ok: false, status: 403, error: "Forbidden origin" }
  if (!token || headers["x-docs-token"] !== token) return { ok: false, status: 403, error: "Forbidden token" }
  return { ok: true }
}
