import { supabase } from "../supabaseClient"
import type { newSharedExpense, sharedExpense } from "../types/types"

type SharedExpenseRow = {
  id: string
  user_id: string
  transaccion_id: string
  persona: string
  monto: number
  cobrado_at: string | null
  cobro_transaccion_id: string | null
  created_at: string
}

const toModel = (row: SharedExpenseRow): sharedExpense => ({
  id: row.id,
  user_id: row.user_id,
  transaccionId: row.transaccion_id,
  persona: row.persona,
  monto: Number(row.monto),
  cobradoAt: row.cobrado_at,
  cobroTransaccionId: row.cobro_transaccion_id,
  created_at: row.created_at,
})

const TABLE = "GastosCompartidos"
const SELECT_COLUMNS = "id, user_id, transaccion_id, persona, monto, cobrado_at, cobro_transaccion_id, created_at"

export const sharedExpensesService = {
  async getByUserId(userId: string) {
    const { data, error } = await supabase
      .from(TABLE)
      .select(SELECT_COLUMNS)
      .eq("user_id", userId)
      .order("created_at", { ascending: false })

    if (error) throw error
    return (data as SharedExpenseRow[]).map(toModel)
  },

  async create(userId: string, shared: newSharedExpense) {
    const { data, error } = await supabase
      .from(TABLE)
      .insert([{ user_id: userId, transaccion_id: shared.transaccionId, persona: shared.persona.trim(), monto: shared.monto }])
      .select(SELECT_COLUMNS)
      .single()

    if (error) throw error
    return toModel(data as SharedExpenseRow)
  },

  /** Marca como cobrado (o lo reabre pasando `cobradoAt: null`). */
  async setCollected(userId: string, id: string, cobradoAt: string | null, cobroTransaccionId: string | null) {
    const { data, error } = await supabase
      .from(TABLE)
      .update({ cobrado_at: cobradoAt, cobro_transaccion_id: cobroTransaccionId })
      .eq("id", id)
      .eq("user_id", userId)
      .select(SELECT_COLUMNS)
      .single()

    if (error) throw error
    return toModel(data as SharedExpenseRow)
  },

  async remove(userId: string, id: string) {
    const { error } = await supabase.from(TABLE).delete().eq("id", id).eq("user_id", userId)
    if (error) throw error
  },
}
