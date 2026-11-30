/**
 * Cliente de Supabase FALSO para el modo demo: guarda todo en memoria (se
 * reinicia al recargar la página) y arranca con datos ficticios.
 *
 * Implementa solo la parte de la API que usa la app:
 *   from(t).select().eq().order().single()/maybeSingle()
 *   from(t).insert([...]).select().single()
 *   from(t).update({...}).eq().select().single()
 *   from(t).delete().eq()
 *   from(t).upsert([...], { onConflict, ignoreDuplicates })
 *   auth.getSession / getUser / onAuthStateChange / signInWithPassword / signUp / signOut
 *
 * Nunca se usa en producción: ver `isDemoMode` en supabaseClient.ts.
 */
import { DEMO_USER_ID, buildDemoData } from "./demoData"

type Row = Record<string, unknown>
type Store = Record<string, Row[]>
type Result = { data: unknown; error: { message: string } | null }

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value))

const compare = (a: unknown, b: unknown) => {
  if (typeof a === "number" && typeof b === "number") return a - b
  return String(a ?? "").localeCompare(String(b ?? ""))
}

class DemoQuery implements PromiseLike<Result> {
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select"
  private filters: Array<[string, unknown]> = []
  private orderBy: { column: string; ascending: boolean } | null = null
  private payload: Row[] = []
  private mode: "many" | "single" | "maybe" = "many"
  private onConflict: string[] = []
  private ignoreDuplicates = false

  private store: Store
  private table: string

  constructor(store: Store, table: string) {
    this.store = store
    this.table = table
  }

  select() {
    return this
  }
  insert(rows: Row | Row[]) {
    this.op = "insert"
    this.payload = Array.isArray(rows) ? rows : [rows]
    return this
  }
  update(values: Row) {
    this.op = "update"
    this.payload = [values]
    return this
  }
  delete() {
    this.op = "delete"
    return this
  }
  upsert(rows: Row | Row[], opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
    this.op = "upsert"
    this.payload = Array.isArray(rows) ? rows : [rows]
    this.onConflict = (opts.onConflict ?? "id").split(",").map(s => s.trim())
    this.ignoreDuplicates = Boolean(opts.ignoreDuplicates)
    return this
  }
  eq(column: string, value: unknown) {
    this.filters.push([column, value])
    return this
  }
  order(column: string, opts: { ascending?: boolean } = {}) {
    this.orderBy = { column, ascending: opts.ascending ?? true }
    return this
  }
  single() {
    this.mode = "single"
    return this
  }
  maybeSingle() {
    this.mode = "maybe"
    return this
  }

  then<TResult1 = Result, TResult2 = never>(
    onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2> {
    // Pequeña demora para que se vean los estados de "cargando" como con la base real.
    return new Promise<Result>(resolve => setTimeout(() => resolve(this.execute()), 120)).then(onfulfilled, onrejected)
  }

  private matches = (row: Row) => this.filters.every(([col, val]) => row[col] === val)

  private newRow(values: Row): Row {
    return { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...values }
  }

  private execute(): Result {
    const rows = (this.store[this.table] ??= [])
    let result: Row[] = []

    switch (this.op) {
      case "select":
        result = rows.filter(this.matches)
        break
      case "insert":
        result = this.payload.map(v => this.newRow(v))
        rows.push(...result)
        break
      case "update":
        result = rows.filter(this.matches)
        result.forEach(r => Object.assign(r, this.payload[0]))
        break
      case "delete":
        this.store[this.table] = rows.filter(r => !this.matches(r))
        break
      case "upsert":
        for (const values of this.payload) {
          const existing = rows.find(r => this.onConflict.every(k => r[k] === values[k]))
          if (existing) {
            if (this.ignoreDuplicates) continue
            Object.assign(existing, values)
            result.push(existing)
          } else {
            const created = this.newRow(values)
            rows.push(created)
            result.push(created)
          }
        }
        break
    }

    if (this.orderBy) {
      const { column, ascending } = this.orderBy
      result = [...result].sort((a, b) => compare(a[column], b[column]) * (ascending ? 1 : -1))
    }

    const data = clone(result)
    if (this.mode === "single") {
      if (data.length !== 1) return { data: null, error: { message: `Se esperaba 1 fila en ${this.table}` } }
      return { data: data[0], error: null }
    }
    if (this.mode === "maybe") return { data: data[0] ?? null, error: null }
    return { data, error: null }
  }
}

type AuthListener = (event: string, session: unknown) => void

export function createDemoClient() {
  const store: Store = buildDemoData()
  const listeners = new Set<AuthListener>()

  const makeSession = (email: string) => ({
    access_token: "demo-token",
    token_type: "bearer",
    user: { id: DEMO_USER_ID, email, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" },
  })

  // Arranca con la sesión iniciada para ir directo al dashboard.
  let session: ReturnType<typeof makeSession> | null = makeSession("demo@cashflow.app")
  const emit = (event: string) => listeners.forEach(cb => cb(event, session))

  return {
    from: (table: string) => new DemoQuery(store, table),
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      getUser: async () => ({ data: { user: session?.user ?? null }, error: null }),
      onAuthStateChange: (cb: AuthListener) => {
        listeners.add(cb)
        return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }
      },
      signInWithPassword: async ({ email }: { email: string; password: string }) => {
        session = makeSession(email)
        emit("SIGNED_IN")
        return { data: { user: session.user, session }, error: null }
      },
      signUp: async ({ email }: { email: string; password: string }) => {
        const user = makeSession(email).user
        return { data: { user, session: null }, error: null }
      },
      signOut: async () => {
        session = null
        emit("SIGNED_OUT")
        return { error: null }
      },
    },
  }
}
