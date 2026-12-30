export interface ParsedArgs {
  confirm: boolean
  productionAck: boolean
  unknown: string[]
}

export interface GuardResult {
  mode: "dry-run" | "write" | "refuse"
  reasons: string[]
}

export interface AccountPlan {
  id: string
  type: string
  removedTransactions: number
  remainingTransactions: number
  delta: number
  balanceBefore: number
  balanceAfter: number
}

export interface PlanInput {
  appointments: number
  serviceFacts: number
  accounts: AccountPlan[]
}

export const CONFIRM_ENV = "ZERO_FACTS_CONFIRM"
export const PRODUCTION_FLAG = "--i-know-this-is-production"

export function parseArgs(argv: string[]): ParsedArgs {
  const result: ParsedArgs = { confirm: false, productionAck: false, unknown: [] }
  for (const arg of argv) {
    if (arg === "--confirm") result.confirm = true
    else if (arg === PRODUCTION_FLAG) result.productionAck = true
    else if (arg === "--dry-run") continue
    else result.unknown.push(arg)
  }
  return result
}

export function evaluateGuards(input: {
  args: ParsedArgs
  env: Record<string, string | undefined>
  dbName: string
}): GuardResult {
  const { args, env, dbName } = input
  const reasons: string[] = []

  for (const arg of args.unknown) reasons.push(`Unknown argument: ${arg}`)

  if (env.NODE_ENV === "production" && !args.productionAck) {
    reasons.push(`NODE_ENV=production requires the ${PRODUCTION_FLAG} flag`)
  }

  if (args.confirm && env[CONFIRM_ENV] !== dbName) {
    reasons.push(`--confirm requires ${CONFIRM_ENV}=${dbName} (the target database name)`)
  }

  if (reasons.length > 0) return { mode: "refuse", reasons }
  return { mode: args.confirm ? "write" : "dry-run", reasons }
}

export function describeConnection(uri: string, dbName: string): string {
  const withoutScheme = uri.replace(/^[a-z+]+:\/\//i, "")
  const authority = withoutScheme.split(/[/?]/)[0] ?? ""
  const host = authority.slice(authority.lastIndexOf("@") + 1)
  return `host=${host} database=${dbName}`
}

function money(value: number): string {
  return value.toFixed(2)
}

export function buildPlanSummary(input: PlanInput): string {
  const removed = input.accounts.reduce((sum, a) => sum + a.removedTransactions, 0)
  const lines = [
    `${input.appointments} appointments and ${input.serviceFacts} service facts to delete`,
    `${removed} ledger entries to remove across ${input.accounts.length} financial accounts`,
  ]
  for (const a of input.accounts) {
    lines.push(
      `  account ${a.id} (${a.type}): -${a.removedTransactions} entries, ` +
        `delta ${money(-a.delta)}, balance ${money(a.balanceBefore)} -> ${money(a.balanceAfter)}`
    )
  }
  return lines.join("\n")
}

export function findResidualBalanceWarnings(accounts: AccountPlan[]): string[] {
  return accounts
    .filter((a) => a.remainingTransactions === 0 && a.balanceAfter !== 0)
    .map(
      (a) =>
        `WARNING account ${a.id} (${a.type}) loses all its entries but would keep balance ${money(a.balanceAfter)}`
    )
}
