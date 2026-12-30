# WorkPlanner Load Tests

Performance validation for SC-007 (<500ms p95 latency) and SC-008 (<2s agenda load).

## Prerequisites

1. **MongoDB** running with load test data
2. **Next.js** dev server running
3. **Auth token** for a load test admin user
4. **k6** installed (https://grafana.com/docs/k6/latest/set-up/install-k6/)

## Setup

### 1. Seed load test data

```bash
# From project root
MONGO_URI="mongodb+srv://..." npx tsx scripts/seed-load-test.ts

# Or with clean flag (drops existing load test data first)
MONGO_URI="mongodb+srv://..." npx tsx scripts/seed-load-test.ts --clean
```

This creates:
- 100 tenants (loadtest-001 through loadtest-100)
- 10 clients, 5 providers, 50 services, 1 location per tenant
- 1,000 appointments per tenant (~33/day across 30 days)
- Admin user per tenant (email: loadtest-XXX@loadtest.com, password: loadtest)

### 2. Start the Next.js dev server

```bash
npm run dev
```

### 3. Generate an auth token

Sign in as a load test admin user via the app, then extract the JWT from the session cookie.
Alternatively, use the auth API:

```bash
curl -X POST http://localhost:4200/api/auth/signin/credentials \
  -H "Content-Type: application/json" \
  -d '{"email":"loadtest-001@loadtest.com","password":"loadtest"}' \
  -c cookies.txt

# Extract token from cookies or use browser dev tools
```

### 4. Run load tests

```bash
cd load-tests

# Run concurrent companies scenario (SC-007)
K6_BASE_URL=http://localhost:4200 K6_AUTH_TOKEN=<token> k6 run scenarios.js --env SCENARIO=concurrent

# Run agenda load scenario (SC-008)
K6_BASE_URL=http://localhost:4200 K6_AUTH_TOKEN=<token> k6 run scenarios.js --env SCENARIO=agenda

# Run both scenarios
K6_BASE_URL=http://localhost:4200 K6_AUTH_TOKEN=<token> k6 run scenarios.js
```

### 5. Review results

k6 outputs:
- **p50, p95, p99 latency** per scenario
- **Throughput** (requests/second)
- **Error rate**

Check `results/summary.md` for recorded results.

## Scenarios

### concurrent_companies (SC-007)

Simulates 100 concurrent company admins making API requests:
- Ramp 0→100 VUs over 2 minutes
- Hold at 100 VUs for 5 minutes
- Ramp down over 1 minute
- Each VU: dashboard, appointments list, clients list, appointment create

**Threshold**: p95 < 500ms, error rate < 1%

### agenda_load (SC-008)

Simulates loading a week view with 1,000 appointments:
- 1 VU, 50 iterations
- GET /api/admin/appointments?view=week&date=<date with 1000 appointments>

**Threshold**: p95 < 2000ms
