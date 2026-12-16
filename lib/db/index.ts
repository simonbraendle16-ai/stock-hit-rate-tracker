import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import * as schema from './schema'
import { AsyncLocalStorage } from 'node:async_hooks'

/** Die Neon-Postgres-Verbindung, bereitgestellt als DATABASE_URL. */
const connectionString = process.env.DATABASE_URL

export const pool = new Pool({ connectionString, max: 10, application_name: 'tracker-core', connectionTimeoutMillis:8_000 })
// Idle connection failures must not terminate the process; queries still reject.
pool.on('error', () => {})
const operationDeadlines=new AsyncLocalStorage<number>()
// Only callers that opt into a deadline receive a per-query client timeout.
// Transaction cleanup must remain possible after the working deadline expired.
pool.on('connect',client=>{
  const original=client.query.bind(client)
  // Keep pg's overloads at the boundary. Forward values and callbacks unchanged.
  client.query=((config:string | {text?:string},...args:unknown[])=>{
    const deadline=operationDeadlines.getStore()
    if(deadline==null)return Reflect.apply(original,client,[config,...args])
    const text=typeof config==='string'?config:config?.text??''
    const cleanup=/^\s*(?:ROLLBACK|COMMIT|RELEASE)\b/i.test(text)
    const remaining=cleanup?4_000:Math.min(4_000,deadline-Date.now())
    if(remaining<=0)throw new Error('Depotzyklus hat sein Datenbank-Zeitbudget erreicht; gespeicherte Arbeit wird fortgesetzt.')
    const timed={...(typeof config==='string'?{text:config}:config),query_timeout:remaining}
    return Reflect.apply(original,client,[timed,...args])
  }) as typeof client.query
})

export function withDatabaseDeadline<T>(deadline:number,callback:()=>Promise<T>):Promise<T>{
  return operationDeadlines.run(deadline,callback)
}
const database = drizzle(pool, { schema })
export type DatabaseTransaction = Parameters<Parameters<typeof database.transaction>[0]>[0]
const transactions = new AsyncLocalStorage<DatabaseTransaction>()

/** Locked trade operations share one connection, including existing helpers. */
export const db: typeof database = new Proxy(database, {
  get(target, property) {
    const connection = transactions.getStore() ?? target
    if (property === 'transaction') {
      return (callback: (tx: DatabaseTransaction) => Promise<unknown>, config?: Parameters<typeof database.transaction>[1]) => {
        const run = (tx: DatabaseTransaction) => transactions.run(tx, () => callback(tx))
        const active = transactions.getStore()
        return active ? active.transaction(run) : database.transaction(run, config)
      }
    }
    const value = Reflect.get(connection, property)
    return typeof value === 'function' ? value.bind(connection) : value
  },
})

// Reserve pool capacity for auth's direct Pool queries while trades hold locks.
// Without this, ten waiting trade transactions can starve the lock holder's auth query.
let activeTradeTransactions = 0
const waitingTradeTransactions: Array<() => void> = []
const tradeTransactionLimit = Math.max(1, Math.floor((pool.options?.max ?? 10) / 2))

export async function inDatabaseTransaction<T>(callback: () => Promise<T>): Promise<T> {
  if (transactions.getStore()) return db.transaction(() => callback())
  if (activeTradeTransactions >= tradeTransactionLimit) {
    await new Promise<void>((resolve) => waitingTradeTransactions.push(resolve))
  } else {
    activeTradeTransactions++
  }
  try {
    return await db.transaction(() => callback())
  } finally {
    const next = waitingTradeTransactions.shift()
    if (next) next()
    else activeTradeTransactions--
  }
}
