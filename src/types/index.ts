export interface DatabaseConfig {
  uri: string
  dbName: string
}

export interface HealthStatus {
  status: "ok" | "error"
  timestamp: string
  uptime: number
  database: "connected" | "disconnected" | "error"
  version?: string | undefined
  commit?: string | null
}
