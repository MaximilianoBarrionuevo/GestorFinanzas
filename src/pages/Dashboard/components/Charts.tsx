import { useMemo, useState } from "react"
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { BarChart3, ListOrdered } from "lucide-react"
import { format, isSameDay, isSameMonth, isSameWeek, subMonths } from "date-fns"
import { es } from "date-fns/locale"
import type { transactions } from "../../../types/types"
import { esReintegro, formatArs, parseIsoDate } from "../../../lib/Finance"

type Props = {
  transactions: transactions[]
}

// Validados con el chequeo de daltonismo (CVD ΔE 10.5) y contraste >= 3:1 sobre blanco.
const COLOR_INGRESO = "#2E6F40"
const COLOR_EGRESO = "#C2417F"

const MESES = 6
const TOP_CATEGORIAS = 6

type Periodo = "semana" | "mes" | "mes-anterior"
const PERIODOS: { id: Periodo; label: string }[] = [
  { id: "semana", label: "Semana" },
  { id: "mes", label: "Este mes" },
  { id: "mes-anterior", label: "Mes anterior" },
]

const compactArs = (value: number) =>
  `$${new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 }).format(value)}`

type MesDatos = { key: string; label: string; ingresos: number; egresos: number }

function EvolucionTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: MesDatos }> }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  const saldo = d.ingresos - d.egresos
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg shadow-slate-900/10 tabular-nums">
      <p className="font-semibold text-slate-900 capitalize mb-1">{d.label}</p>
      <p className="flex items-center justify-between gap-4 text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-sm" style={{ background: COLOR_INGRESO }} /> Ingresos
        </span>
        <span className="text-slate-900">{formatArs(d.ingresos)}</span>
      </p>
      <p className="flex items-center justify-between gap-4 text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-sm" style={{ background: COLOR_EGRESO }} /> Egresos
        </span>
        <span className="text-slate-900">{formatArs(d.egresos)}</span>
      </p>
      <p className="flex items-center justify-between gap-4 mt-1 pt-1 border-t border-slate-100 text-slate-600">
        <span>Saldo</span>
        <span className={saldo >= 0 ? "text-emerald-700 font-semibold" : "text-rose-700 font-semibold"}>
          {saldo >= 0 ? "+" : "-"}
          {formatArs(Math.abs(saldo))}
        </span>
      </p>
    </div>
  )
}

export default function Charts({ transactions }: Props) {
  const [periodo, setPeriodo] = useState<Periodo>("mes")

  // --- Evolución de los últimos 6 meses ----------------------------------
  const evolucion = useMemo<MesDatos[]>(() => {
    const now = new Date()
    const meses = Array.from({ length: MESES }, (_, i) => {
      const fecha = subMonths(new Date(now.getFullYear(), now.getMonth(), 1), MESES - 1 - i)
      return {
        key: format(fecha, "yyyy-MM"),
        label: format(fecha, "MMMM yyyy", { locale: es }),
        corto: format(fecha, "MMM", { locale: es }).replace(".", ""),
        ingresos: 0,
        egresos: 0,
      }
    })
    const porKey = new Map(meses.map(m => [m.key, m]))
    for (const t of transactions) {
      const mes = porKey.get(t.date.slice(0, 7))
      if (!mes) continue
      if (esReintegro(t)) mes.egresos -= t.amount
      else if (t.type === "ingreso") mes.ingresos += t.amount
      else mes.egresos += Math.abs(t.amount)
    }
    return meses
  }, [transactions])

  // --- Ranking de gastos por categoría -----------------------------------
  const ranking = useMemo(() => {
    const now = new Date()
    const mesAnterior = subMonths(now, 1)
    const enPeriodo = (d: Date) =>
      periodo === "semana"
        ? isSameWeek(d, now, { weekStartsOn: 1 })
        : periodo === "mes"
        ? isSameMonth(d, now)
        : isSameMonth(d, mesAnterior)

    const totales = new Map<string, number>()
    for (const t of transactions) {
      if (t.type !== "egreso") continue
      if (!enPeriodo(parseIsoDate(t.date))) continue
      totales.set(t.category, (totales.get(t.category) ?? 0) + Math.abs(t.amount))
    }

    const ordenadas = [...totales.entries()].sort((a, b) => b[1] - a[1])
    const total = ordenadas.reduce((acc, [, v]) => acc + v, 0)
    const top = ordenadas.slice(0, TOP_CATEGORIAS)
    const resto = ordenadas.slice(TOP_CATEGORIAS).reduce((acc, [, v]) => acc + v, 0)
    if (resto > 0) top.push([`Otras (${ordenadas.length - TOP_CATEGORIAS})`, resto])

    const max = top[0]?.[1] ?? 0
    return { total, filas: top.map(([nombre, valor]) => ({ nombre, valor, pct: total ? (valor / total) * 100 : 0, ancho: max ? (valor / max) * 100 : 0 })) }
  }, [transactions, periodo])

  const gastoHoy = useMemo(
    () =>
      transactions
        .filter(t => t.type === "egreso" && isSameDay(parseIsoDate(t.date), new Date()))
        .reduce((acc, t) => acc + Math.abs(t.amount), 0),
    [transactions]
  )

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      {/* Evolución mensual */}
      <section className="lg:col-span-3 rounded-2xl border border-slate-100 bg-white shadow-sm p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 inline-flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-700" aria-hidden /> Ingresos y egresos
            </h2>
            <p className="text-sm text-slate-500">Últimos {MESES} meses</p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-600" aria-label="Referencias">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: COLOR_INGRESO }} /> Ingresos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: COLOR_EGRESO }} /> Egresos
            </span>
          </div>
        </div>

        <div className="h-64" role="img" aria-label={`Ingresos y egresos de los últimos ${MESES} meses`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={evolucion} barGap={2} barCategoryGap="28%" margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="#eef2f0" />
              <XAxis
                dataKey="corto"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 12, fill: "#64748b" }}
              />
              <YAxis
                tickFormatter={compactArs}
                tickLine={false}
                axisLine={false}
                width={56}
                tick={{ fontSize: 11, fill: "#94a3b8" }}
              />
              <Tooltip content={<EvolucionTooltip />} cursor={{ fill: "#f1f5f4" }} />
              <Bar dataKey="ingresos" name="Ingresos" fill={COLOR_INGRESO} radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="egresos" name="Egresos" fill={COLOR_EGRESO} radius={[4, 4, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Vista en tabla para lectores de pantalla */}
        <table className="sr-only">
          <caption>Ingresos y egresos por mes</caption>
          <thead>
            <tr>
              <th>Mes</th>
              <th>Ingresos</th>
              <th>Egresos</th>
            </tr>
          </thead>
          <tbody>
            {evolucion.map(m => (
              <tr key={m.key}>
                <td>{m.label}</td>
                <td>{formatArs(m.ingresos)}</td>
                <td>{formatArs(m.egresos)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Ranking de gastos */}
      <section className="lg:col-span-2 rounded-2xl border border-slate-100 bg-white shadow-sm p-5 md:p-6 flex flex-col">
        <div className="mb-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 inline-flex items-center gap-2">
                <ListOrdered className="w-4 h-4 text-emerald-700" aria-hidden /> En qué gastaste
              </h2>
              <p className="text-sm text-slate-500 tabular-nums">
                {formatArs(ranking.total)} en total
                {gastoHoy > 0 && periodo !== "mes-anterior" && <> · {formatArs(gastoHoy)} hoy</>}
              </p>
            </div>
          </div>

          <div role="radiogroup" aria-label="Período" className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
            {PERIODOS.map(p => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={periodo === p.id}
                onClick={() => setPeriodo(p.id)}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  periodo === p.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {ranking.filas.length === 0 ? (
          <p className="flex-1 grid place-items-center text-sm text-slate-400 py-10">No hay gastos en este período.</p>
        ) : (
          <ul className="space-y-3">
            {ranking.filas.map(fila => (
              <li key={fila.nombre} title={`${fila.nombre}: ${formatArs(fila.valor)} (${fila.pct.toFixed(1)}%)`}>
                <div className="flex items-baseline justify-between gap-3 text-sm mb-1">
                  <span className="truncate text-slate-700">{fila.nombre}</span>
                  <span className="shrink-0 tabular-nums text-slate-900 font-medium">
                    {formatArs(fila.valor)}
                    <span className="ml-1.5 text-xs font-normal text-slate-400">{fila.pct.toFixed(0)}%</span>
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.max(fila.ancho, 2)}%`, background: COLOR_INGRESO }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
