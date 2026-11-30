import { useCallback, useEffect, useState } from "react"
import type { sharedExpense } from "../types/types"
import { sharedExpensesService } from "../Services/SharedExpensesService"
import { useToast } from "../Context/ToastContext"

export function useSharedExpenses(userId: string | undefined) {
  const [sharedList, setSharedList] = useState<sharedExpense[]>([])
  const [loading, setLoading] = useState(true)
  const { showError, showSuccess } = useToast()

  useEffect(() => {
    if (!userId) {
      setSharedList([])
      setLoading(false)
      return
    }

    let cancelled = false
    setLoading(true)
    sharedExpensesService
      .getByUserId(userId)
      .then(data => {
        if (!cancelled) setSharedList(data)
      })
      .catch(() => {
        if (!cancelled) showError("No pudimos cargar tus gastos compartidos. Probá recargar la página.")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [userId, showError])

  const addShared = useCallback(
    async (transaccionId: string, persona: string, monto: number) => {
      if (!userId) return null
      try {
        const data = await sharedExpensesService.create(userId, { transaccionId, persona, monto })
        setSharedList(prev => [data, ...prev])
        return data
      } catch {
        showError("El gasto se guardó, pero no pudimos registrar la parte compartida. Intentá de nuevo desde Compartidos.")
        return null
      }
    },
    [userId, showError]
  )

  /** Marca varios como cobrados de una vez (mismo cobro). */
  const markCollected = useCallback(
    async (ids: string[], cobradoAt: string, cobroTransaccionId: string | null) => {
      if (!userId) return false
      try {
        const updated = await Promise.all(
          ids.map(id => sharedExpensesService.setCollected(userId, id, cobradoAt, cobroTransaccionId))
        )
        const byId = new Map(updated.map(s => [s.id, s]))
        setSharedList(prev => prev.map(s => byId.get(s.id) ?? s))
        return true
      } catch {
        showError("No se pudo marcar como cobrado. Intentá de nuevo.")
        return false
      }
    },
    [userId, showError]
  )

  /** Vuelve a dejar pendientes los gastos indicados. */
  const reopen = useCallback(
    async (ids: string[], { silent = false } = {}) => {
      if (!userId) return false
      try {
        const updated = await Promise.all(ids.map(id => sharedExpensesService.setCollected(userId, id, null, null)))
        const byId = new Map(updated.map(s => [s.id, s]))
        setSharedList(prev => prev.map(s => byId.get(s.id) ?? s))
        if (!silent) showSuccess("Cobro deshecho")
        return true
      } catch {
        showError("No se pudo deshacer el cobro. Intentá de nuevo.")
        return false
      }
    },
    [userId, showError, showSuccess]
  )

  const removeShared = useCallback(
    async (id: string, { silent = false } = {}) => {
      if (!userId) return false
      try {
        await sharedExpensesService.remove(userId, id)
        setSharedList(prev => prev.filter(s => s.id !== id))
        if (!silent) showSuccess("Ya no figura como compartido")
        return true
      } catch {
        showError("No se pudo quitar el gasto compartido. Intentá de nuevo.")
        return false
      }
    },
    [userId, showError, showSuccess]
  )

  /**
   * Después de borrar un movimiento: quita lo compartido de ese egreso y, si era
   * el ingreso de un cobro, deja esos gastos otra vez pendientes. En Supabase la
   * FK ya lo hace (cascade / set null + trigger); hacerlo acá mantiene la lista
   * al día sin recargar y cubre el modo demo, que no tiene FKs.
   */
  const afterTransactionDeleted = useCallback(
    async (transactionId: string) => {
      const propios = sharedList.filter(s => s.transaccionId === transactionId)
      const cobradosConEste = sharedList.filter(s => s.cobroTransaccionId === transactionId)
      await Promise.all(propios.map(s => removeShared(s.id, { silent: true })))
      if (cobradosConEste.length > 0) await reopen(cobradosConEste.map(s => s.id), { silent: true })
    },
    [sharedList, removeShared, reopen]
  )

  return { sharedList, loading, addShared, markCollected, reopen, removeShared, afterTransactionDeleted }
}
