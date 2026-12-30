import mongoose from "mongoose"

const MONGO_URI = process.argv.find((a) => a.startsWith("--mongo="))?.split("=")[1] || process.env.MONGO_URI
const CLEAN = process.argv.includes("--clean")

if (!MONGO_URI) {
  console.error("Usage: npx tsx scripts/seed-load-test.ts [--mongo=URI] [--clean]")
  console.error("  or set MONGO_URI environment variable")
  process.exit(1)
}

const TENANT_COUNT = 100
const APPOINTMENTS_PER_TENANT = 1000
const CLIENTS_PER_TENANT = 10
const PROVIDERS_PER_TENANT = 5
const SERVICES_PER_TENANT = 50
const LOCATIONS_PER_TENANT = 1

const STATUS_WEIGHTS: Array<{ status: string; weight: number }> = [
  { status: "scheduled", weight: 70 },
  { status: "confirmed", weight: 15 },
  { status: "executed", weight: 10 },
  { status: "canceled", weight: 5 },
]

function weightedRandomStatus(): string {
  const total = STATUS_WEIGHTS.reduce((s, w) => s + w.weight, 0)
  let r = Math.random() * total
  for (const sw of STATUS_WEIGHTS) {
    r -= sw.weight
    if (r <= 0) return sw.status
  }
  return "scheduled"
}

function randomDate(baseDate: Date, dayOffset: number): Date {
  const d = new Date(baseDate)
  d.setDate(d.getDate() + dayOffset)
  return d
}

function randomTime(): string {
  const hour = 7 + Math.floor(Math.random() * 11) // 07:00–17:00
  const minute = Math.random() < 0.5 ? "00" : "30"
  return `${String(hour).padStart(2, "0")}:${minute}`
}

function endTimeFromStart(start: string): string {
  const [h, m] = start.split(":").map(Number)
  const endMinutes = h * 60 + m + 60 + Math.floor(Math.random() * 60) // 60–119 min
  const eh = Math.floor(endMinutes / 60) % 24
  const em = endMinutes % 60
  return `${String(eh).padStart(2, "0")}:${String(em).padStart(2, "0")}`
}

async function cleanLoadTestData(db: mongoose.mongo.Db) {
  console.log("Cleaning existing load test data...")
  const collections = ["tenants", "users", "clients", "providers", "services", "locations", "appointments"]
  for (const col of collections) {
    const result = await db.collection(col).deleteMany({})
    console.log(`  ${col}: deleted ${result.deletedCount} documents`)
  }
}

async function seed() {
  console.log(`Connecting to MongoDB...`)
  await mongoose.connect(MONGO_URI!)
  const db = mongoose.connection.db!

  if (CLEAN) {
    await cleanLoadTestData(db)
  }

  const now = new Date()
  const tenantIds: mongoose.Types.ObjectId[] = []

  for (let t = 1; t <= TENANT_COUNT; t++) {
    const tenantId = new mongoose.Types.ObjectId()
    tenantIds.push(tenantId)
    const slug = `loadtest-${String(t).padStart(3, "0")}`

    // Create tenant
    await db.collection("tenants").insertOne({
      _id: tenantId,
      name: `Load Test Company ${t}`,
      slug,
      subscriptionStatus: "active",
      plan: "starter",
      contactEmail: `${slug}@loadtest.com`,
      settings: {
        defaultTimezone: "America/Sao_Paulo",
        currency: "BRL",
        dailyAgendaSendTime: "11:00",
        emailNotifications: true,
      },
      createdAt: now,
      updatedAt: now,
    })

    // Create admin user for this tenant
    await db.collection("users").insertOne({
      name: `Admin ${slug}`,
      email: `${slug}@loadtest.com`,
      password: "$2a$12$placeholder", // bcrypt hash of "loadtest"
      isActive: true,
      tenants: [{ tenantId, role: "admin" }],
      activeTenant: tenantId,
      themePreference: "pastel",
      createdAt: now,
      updatedAt: now,
    })

    // Create clients
    const clientIds: mongoose.Types.ObjectId[] = []
    for (let c = 1; c <= CLIENTS_PER_TENANT; c++) {
      const clientId = new mongoose.Types.ObjectId()
      clientIds.push(clientId)
      await db.collection("clients").insertOne({
        _id: clientId,
        tenantId,
        name: `Client ${c} - ${slug}`,
        email: `client${c}@${slug}.com`,
        phone: `+5511999${String(t).padStart(4, "0")}${String(c).padStart(2, "0")}`,
        status: "active",
        createdAt: now,
        updatedAt: now,
      })
    }

    // Create providers
    const providerIds: mongoose.Types.ObjectId[] = []
    for (let p = 1; p <= PROVIDERS_PER_TENANT; p++) {
      const providerId = new mongoose.Types.ObjectId()
      providerIds.push(providerId)
      await db.collection("providers").insertOne({
        _id: providerId,
        tenantId,
        name: `Provider ${p} - ${slug}`,
        email: `provider${p}@${slug}.com`,
        phone: `+5511988${String(t).padStart(4, "0")}${String(p).padStart(2, "0")}`,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
    }

    // Create services
    const serviceIds: mongoose.Types.ObjectId[] = []
    const categories = ["Cleaning", "Gardening", "Maintenance", "Pest Control", "Security"]
    for (let s = 1; s <= SERVICES_PER_TENANT; s++) {
      const serviceId = new mongoose.Types.ObjectId()
      serviceIds.push(serviceId)
      await db.collection("services").insertOne({
        _id: serviceId,
        tenantId,
        name: `Service ${s} - ${slug}`,
        category: categories[s % categories.length],
        estimatedDuration: 60 + (s % 4) * 15,
        defaultPrice: 100 + (s % 10) * 50,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
    }

    // Create locations (1 per tenant, linked to first client)
    const locationId = new mongoose.Types.ObjectId()
    await db.collection("locations").insertOne({
      _id: locationId,
      tenantId,
      clientId: clientIds[0],
      name: `Main Location - ${slug}`,
      address: `${t} Load Test Street`,
      city: "Sao Paulo",
      state: "SP",
      zip: "01000-000",
      createdAt: now,
      updatedAt: now,
    })

    // Create 1,000 appointments spread across 30 days
    const appointmentDocs: Record<string, unknown>[] = []
    for (let a = 1; a <= APPOINTMENTS_PER_TENANT; a++) {
      const dayOffset = Math.floor((a - 1) / 33) // ~33 per day across 30 days
      const date = randomDate(now, dayOffset)
      const startTime = randomTime()
      const client = clientIds[Math.floor(Math.random() * clientIds.length)]
      const provider = providerIds[Math.floor(Math.random() * providerIds.length)]
      const service = serviceIds[Math.floor(Math.random() * serviceIds.length)]

      appointmentDocs.push({
        tenantId,
        clientId: client,
        locationId,
        serviceId: service,
        providerId: provider,
        date,
        startTime,
        endTime: endTimeFromStart(startTime),
        clientCharge: 100 + Math.floor(Math.random() * 401), // 100–500
        providerPayment: 50 + Math.floor(Math.random() * 251), // 50–300
        status: weightedRandomStatus(),
        createdAt: now,
        updatedAt: now,
      })

      if (appointmentDocs.length === 1000) {
        await db.collection("appointments").insertMany(appointmentDocs)
        appointmentDocs.length = 0
      }
    }
    if (appointmentDocs.length > 0) {
      await db.collection("appointments").insertMany(appointmentDocs)
    }

    if (t % 10 === 0 || t === TENANT_COUNT) {
      console.log(`Created tenant ${t}/${TENANT_COUNT} (${slug})`)
    }
  }

  console.log(`\nLoad test seed complete:`)
  console.log(`  Tenants: ${TENANT_COUNT}`)
  console.log(`  Clients: ${TENANT_COUNT * CLIENTS_PER_TENANT}`)
  console.log(`  Providers: ${TENANT_COUNT * PROVIDERS_PER_TENANT}`)
  console.log(`  Services: ${TENANT_COUNT * SERVICES_PER_TENANT}`)
  console.log(`  Locations: ${TENANT_COUNT * LOCATIONS_PER_TENANT}`)
  console.log(`  Appointments: ${TENANT_COUNT * APPOINTMENTS_PER_TENANT}`)
  console.log(`  Admin users: ${TENANT_COUNT}`)
  console.log(
    `  Total documents: ~${TENANT_COUNT * (1 + CLIENTS_PER_TENANT + PROVIDERS_PER_TENANT + SERVICES_PER_TENANT + LOCATIONS_PER_TENANT + APPOINTMENTS_PER_TENANT + 1)}`
  )

  await mongoose.disconnect()
  console.log("Done.")
}

seed().catch((err) => {
  console.error("Seed failed:", err)
  process.exit(1)
})
