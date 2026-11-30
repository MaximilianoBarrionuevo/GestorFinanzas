import { useEffect, useMemo, useState } from "react"
import { CheckCircle2, HandCoins, RotateCcw, Users, X } from "lucide-react"
import type { sharedExpense, transactions } from "../../../types/types"
import { formatArs, parseIsoDate, todayIso } from "../../../lib/Finance"

type Props = {
  shared: sharedExpense[]
  transactions: transactions[]
  loading: boolean
  onCollect: (ids: string[], fecha: string, registrarIngreso: boolean) => Promise<boolean>
  onUndo: (ids: string[], cobroTransaccionId: string | null) => Promise<void>
  onRemove: (id: string) => Promise<unknown>
}

type Pendiente = { s: sharedExpense; tx: transactions | undefined }

const fechaCorta = (iso: string) =>
  parseIsoDate(iso.slice(0, 10)).toLocaleDateString("es-AR", { day: "numeric", month: "short" })

export default function SharedExpensesSection({ shared, transactions, loading, onCollect, onUndo, onRemove }: Props) {
  const [cobro, setCobro] = useState<{ persona: string; items: Pendiente[] } | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)

  const txById = useMemo(() => new Map(transactions.map(t => [t.id, t])), [transactions])

  // Pendientes agrupados por persona (la que más te debe primero).
  const porPersona = useMemo(() => {
    const map = new Map<string, Pendiente[]>()
    for (const s of shared) {
      if (s.cobradoAt) continue
      const lista = map.get(s.persona) ?? []
      lista.push({ s, tx: txById.get(s.transaccionId) })
      map.set(s.persona, lista)
    }
    return [...map.entries()]
      .map(([persona, items]) => ({
        persona,
        items: items.sort((a, b) => (b.tx?.date ?? "").localeCompare(a.tx?.date ?? "")),
        total: items.reduce((acc, i) => acc + i.s.monto, 0),
      }))
      .sort((a, b) => b.total - a.total)
  }, [shared, txById])

  const totalPendiente = porPersona.reduce((acc, p) => acc + p.total, 0)

  // Historial: un renglón por cobro (los gastos saldados juntos van agrupados).
  const historial = useMemo(() => {
    const map = new Map<string, { key: string; persona: string; fecha: string; cobroTx: string | null; items: sharedExpense[] }>()
    for (const s of shared) {
      if (!s.cobradoAt) continue
      const key = s.cobroTransaccionId ?? `${s.persona}|${s.cobradoAt}`
      const g = map.get(key) ?? { key, persona: s.persona, fecha: s.cobradoAt, cobroTx: s.cobroTransaccionId, items: [] }
      g.items.push(s)
      map.set(key, g)
    }
    return [...map.values()].sort((a, b) => b.fecha.localeCompare(a.fecha))
  }, [shared])

  const cobradoEsteMes = useMemo(() => {
    const mes = todayIso().slice(0, 7)
    return shared.filter(s => s.cobradoAt?.startsWith(mes)).reduce((acc, s) => acc + s.monto, 0)
  }, [shared])

  const undo = async (g: (typeof historial)[number]) => {
    setBusyKey(g.key)
    await onUndo(
      g.items.map(i => i.id),
      g.cobroTx
    )
    setBusyKey(null)
  }

  if (loading) {
    return <div className="rounded-2xl border border-slate-100 bg-white shadow-sm h-48 animate-pulse" aria-busy />
  }

  return (
    <div className="space-y-6">
      {/* Resumen */}
      <section className="rounded-2xl border border-slate-100 bg-white shadow-sm p-5 md:p-6">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Gastos compartidos</h2>
            <p className="text-sm text-slate-500 mt-0.5">Lo que pagaste vos y te tienen que devolver.</p>
          </div>
          <dl className="flex gap-8 tabular-nums">
            <div>
              <dt className="text-xs text-slate-500">Te deben</dt>
              <dd className={`text-2xl font-semibold ${totalPendiente > 0 ? "text-slate-900" : "text-slate-400"}`}>
                {formatArs(totalPendiente)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Cobrado este mes</dt>
              <dd className="text-2xl font-semibold text-emerald-700">{formatArs(cobradoEsteMes)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
        {/* Pendientes por persona */}
        <div className="lg:col-span-3 space-y-6">
          {porPersona.length === 0 ? (
            <section className="rounded-2xl border border-slate-100 bg-white shadow-sm px-6 py-12 text-center">
              <Users className="mx-auto w-6 h-6 text-slate-300" aria-hidden />
              <p className="mt-3 text-sm font-medium text-slate-800">Nadie te debe nada</p>
              <p className="mt-1 text-sm text-slate-500">
                Al cargar un egreso en Movimientos, activá “Gasto compartido” para registrar la parte que te devuelven.
              </p>
            </section>
          ) : (
            porPersona.map(p => (
              <section key={p.persona} className="rounded-2xl border border-slate-100 bg-white shadow-sm">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 p-5 md:p-6 pb-4 border-b border-slate-100">
                  <span
                    aria-hidden
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-50 text-sm font-semibold text-emerald-800"
                  >
                    {p.persona.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-base font-semibold text-slate-900 truncate">{p.persona}</h3>
                    <p className="text-sm text-slate-500 tabular-nums">
                      Te debe <span className="font-semibold text-slate-900">{formatArs(p.total)}</span> ·{" "}
                      {p.items.length} {p.items.length === 1 ? "gasto" : "gastos"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCobro({ persona: p.persona, items: p.items })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#2E6F40] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#1f4e2a] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2"
                  >
                    <HandCoins className="w-4 h-4" aria-hidden />
                    {p.items.length === 1 ? "Marcar cobrado" : "Saldar todo"}
                  </button>
                </div>
                <ul className="divide-y divide-slate-100">
                  {p.items.map(item => (
                    <li key={item.s.id} className="group flex items-center gap-3 px-5 md:px-6 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {item.tx?.description || item.tx?.category || "Movimiento eliminado"}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {item.tx ? `${fechaCorta(item.tx.date)} · ${item.tx.category} · total ${formatArs(item.tx.amount)}` : ""}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold text-slate-900 tabular-nums">{formatArs(item.s.monto)}</p>
                      <div className="flex shrink-0 gap-0.5">
                        {p.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setCobro({ persona: p.persona, items: [item] })}
                            className="p-1.5 rounded-md text-slate-400 hover:bg-emerald-50 hover:text-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                            aria-label={`Marcar cobrado solo ${item.tx?.description ?? "este gasto"}`}
                            title="Marcar cobrado solo este"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemove(item.s.id)}
                          className="p-1.5 rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                          aria-label={`Dejar de compartir ${item.tx?.description ?? "este gasto"}`}
                          title="Ya no es compartido (el egreso queda igual)"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>

        {/* Historial de cobros */}
        <section className="lg:col-span-2 rounded-2xl border border-slate-100 bg-white shadow-sm">
          <div className="p-5 md:p-6 pb-4 border-b border-slate-100">
            <h2 className="text-lg font-semibold text-slate-900">Cobros</h2>
            <p className="text-sm text-slate-500 mt-0.5">Lo que ya te devolvieron.</p>
          </div>
          {historial.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-10 px-6">Todavía no registraste ningún cobro.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {historial.map(g => {
                const total = g.items.reduce((acc, i) => acc + i.monto, 0)
                return (
                  <li key={g.key} className="flex items-center gap-3 px-5 md:px-6 py-3">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">{g.persona}</p>
                      <p className="text-xs text-slate-500">
                        {fechaCorta(g.fecha)} · {g.items.length} {g.items.length === 1 ? "gasto" : "gastos"}
                        {g.cobroTx ? " · ingresado en Movimientos" : ""}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold text-emerald-700 tabular-nums">+{formatArs(total)}</p>
                    <button
                      type="button"
                      onClick={() => undo(g)}
                      disabled={busyKey === g.key}
                      className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50"
                      aria-label={`Deshacer cobro de ${g.persona}`}
                      title={g.cobroTx ? "Deshacer: borra el reintegro y vuelve a dejarlo pendiente" : "Deshacer: vuelve a dejarlo pendiente"}
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>

      {cobro && (
        <CollectModal
          key={cobro.items.map(i => i.s.id).join()}
          cobro={cobro}
          onClose={() => setCobro(null)}
          onConfirm={onCollect}
        />
      )}
    </div>
  )
}

function CollectModal({
  cobro,
  onClose,
  onConfirm,
}: {
  cobro: { persona: string; items: Pendiente[] }
  onClose: () => void
  onConfirm: Props["onCollect"]
}) {
  const [fecha, setFecha] = useState(todayIso)
  const [registrar, setRegistrar] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  const total = cobro.items.reduce((acc, i) => acc + i.s.monto, 0)

  const confirmar = async () => {
    setSaving(true)
    const ok = await onConfirm(
      cobro.items.map(i => i.s.id),
      fecha,
      registrar
    )
    setSaving(false)
    if (ok) onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="cobro-titulo"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-5"
        onClick={e => e.stopPropagation()}
      >
        <div>
          <h2 id="cobro-titulo" className="text-lg font-semibold text-slate-900">
            Registrar cobro de {cobro.persona}
          </h2>
          <p className="mt-1 text-sm text-slate-500 tabular-nums">
            {cobro.items.length === 1
              ? cobro.items[0].tx?.description || "1 gasto"
              : `${cobro.items.length} gastos`}{" "}
            · <span className="font-semibold text-slate-900">{formatArs(total)}</span>
          </p>
        </div>

        <div>
          <label htmlFor="cobro-fecha" className="block text-sm font-medium text-slate-700 mb-1">
            Fecha en que te pagó
          </label>
          <input
            id="cobro-fecha"
            type="date"
            value={fecha}
            onChange={e => setFecha(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3.5">
          <input
            type="checkbox"
            checked={registrar}
            onChange={e => setRegistrar(e.target.checked)}
            className="mt-0.5 size-4 accent-[#2E6F40]"
          />
          <span>
            <span className="block text-sm font-medium text-slate-800">Sumarlo a mi saldo</span>
            <span className="block text-xs text-slate-500">
              Crea un ingreso “Reintegro” en Movimientos. Destildalo si la plata no pasó por tu cuenta (ej: te pagó en
              efectivo y ya lo gastaste).
            </span>
          </span>
        </label>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmar}
            disabled={saving || !fecha}
            className="rounded-xl bg-[#2E6F40] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1f4e2a] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            {saving ? "Registrando..." : `Cobré ${formatArs(total)}`}
          </button>
        </div>
      </div>
    </div>
  )
}
