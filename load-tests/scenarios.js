import http from "k6/http"
import { check, sleep } from "k6"
import { Rate, Trend } from "k6/metrics"

const BASE_URL = __ENV.K6_BASE_URL || "http://localhost:4200"
const AUTH_TOKEN = __ENV.K6_AUTH_TOKEN || ""
const SCENARIO = __ENV.SCENARIO || "all"

const errorRate = new Rate("errors")
const p95Latency = new Trend("p95_latency", true)

const headers = {
  "Content-Type": "application/json",
  ...(AUTH_TOKEN ? { Authorization: `Bearer ${AUTH_TOKEN}` } : {}),
}

function randomTenantSlug() {
  const num = Math.floor(Math.random() * 100) + 1
  return `loadtest-${String(num).padStart(3, "0")}`
}

function randomFutureDate() {
  const d = new Date()
  d.setDate(d.getDate() + Math.floor(Math.random() * 30))
  return d.toISOString().split("T")[0]
}

function getAgendaDate() {
  const d = new Date()
  d.setDate(d.getDate() + 5) // date with ~1000 appointments
  return d.toISOString().split("T")[0]
}

export const options = {
  scenarios: {},
}

if (SCENARIO === "all" || SCENARIO === "concurrent") {
  options.scenarios.concurrent_companies = {
    executor: "ramping-vus",
    startVUs: 0,
    stages: [
      { duration: "2m", target: 100 },
      { duration: "5m", target: 100 },
      { duration: "1m", target: 0 },
    ],
    tags: { scenario: "concurrent_companies" },
  }
}

if (SCENARIO === "all" || SCENARIO === "agenda") {
  options.scenarios.agenda_load = {
    executor: "per-vu-iterations",
    vus: 1,
    iterations: 50,
    maxDuration: "5m",
    tags: { scenario: "agenda_load" },
  }
}

export default function () {
  const scenario = __SCENARIO

  if (scenario === "concurrent_companies") {
    runConcurrentCompanies()
  } else if (scenario === "agenda_load") {
    runAgendaLoad()
  } else {
    // Fallback: run both sequentially
    runConcurrentCompanies()
    sleep(1)
    runAgendaLoad()
  }
}

function runConcurrentCompanies() {
  const tenant = randomTenantSlug()
  const date = randomFutureDate()

  // GET dashboard
  const dashRes = http.get(`${BASE_URL}/api/admin/dashboard`, {
    headers,
    tags: { scenario: "concurrent_companies", operation: "dashboard" },
  })
  check(dashRes, {
    "dashboard status 200": (r) => r.status === 200,
    "dashboard response time < 500ms": (r) => r.timings.duration < 500,
  })
  errorRate.add(dashRes.status !== 200)
  p95Latency.add(dashRes.timings.duration)
  sleep(0.5)

  // GET appointments (day view)
  const apptRes = http.get(`${BASE_URL}/api/admin/appointments?view=day&date=${date}`, {
    headers,
    tags: { scenario: "concurrent_companies", operation: "list_appointments" },
  })
  check(apptRes, {
    "appointments status 200": (r) => r.status === 200,
    "appointments response time < 500ms": (r) => r.timings.duration < 500,
  })
  errorRate.add(apptRes.status !== 200)
  p95Latency.add(apptRes.timings.duration)
  sleep(0.5)

  // GET clients
  const clientsRes = http.get(`${BASE_URL}/api/admin/clients`, {
    headers,
    tags: { scenario: "concurrent_companies", operation: "list_clients" },
  })
  check(clientsRes, {
    "clients status 200": (r) => r.status === 200,
    "clients response time < 500ms": (r) => r.timings.duration < 500,
  })
  errorRate.add(clientsRes.status !== 200)
  p95Latency.add(clientsRes.timings.duration)
  sleep(0.5)

  // POST create appointment
  const createPayload = JSON.stringify({
    clientId: "000000000000000000000001",
    locationId: "000000000000000000000002",
    serviceId: "000000000000000000000003",
    providerId: "000000000000000000000004",
    date: date,
    startTime: "09:00",
    endTime: "10:00",
    clientCharge: 200,
    providerPayment: 150,
    status: "scheduled",
  })
  const createRes = http.post(`${BASE_URL}/api/admin/appointments`, createPayload, {
    headers,
    tags: { scenario: "concurrent_companies", operation: "create_appointment" },
  })
  check(createRes, {
    "create appointment status 200 or 201": (r) => r.status === 200 || r.status === 201,
    "create appointment response time < 500ms": (r) => r.timings.duration < 500,
  })
  errorRate.add(createRes.status !== 200 && createRes.status !== 201)
  p95Latency.add(createRes.timings.duration)
}

function runAgendaLoad() {
  const date = getAgendaDate()

  const res = http.get(`${BASE_URL}/api/admin/appointments?view=week&date=${date}`, {
    headers,
    tags: { scenario: "agenda_load", operation: "week_view" },
  })
  check(res, {
    "agenda status 200": (r) => r.status === 200,
    "agenda response time < 2000ms": (r) => r.timings.duration < 2000,
  })
  errorRate.add(res.status !== 200)
  p95Latency.add(res.timings.duration)
}

export function handleSummary(data) {
  const results = {
    timestamp: new Date().toISOString(),
    scenarios: {},
  }

  for (const [key, metrics] of Object.entries(data.root_group.groups)) {
    results.scenarios[key] = {
      http_req_duration: {
        avg: metrics.values?.http_req_duration?.avg,
        p90: metrics.values?.http_req_duration?.["p(90)"],
        p95: metrics.values?.http_req_duration?.["p(95)"],
        p99: metrics.values?.http_req_duration?.["p(99)"],
        max: metrics.values?.http_req_duration?.max,
      },
      http_req_failed: metrics.values?.http_req_failed,
      http_reqs: metrics.values?.http_reqs,
    }
  }

  return {
    "load-tests/results/summary.json": JSON.stringify(results, null, 2),
    stdout: JSON.stringify(results, null, 2),
  }
}
