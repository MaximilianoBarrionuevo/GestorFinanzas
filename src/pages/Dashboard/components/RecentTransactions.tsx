import { useEffect, useMemo, useState } from "react"
import type { sharedExpense, transactions } from "../../../types/types"
import { Pencil, Search, Trash2, Users, X } from "lucide-react"
import { formatArs, parseIsoDate, todayIso, toIsoDate } from "../../../lib/Finance"

type Props = {
  transactions: transactions[]
  onDelete: (transaction: transactions) => void
  onEdit: (transaction: transactions) => void
  shared?: sharedExpense[]
}

type TypeFilter = "todos" | "ingreso" | "egreso"

const TIPOS: { id: TypeFilter; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "ingreso", label: "Ingresos" },
  { id: "egreso", label: "Egresos" },
]

const PAGINA = 30

const CONTROL =
  "rounded-lg border border-slate-200 bg-white text-sm px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-200"

/** "Hoy", "Ayer" o "jueves 26 de noviembre" (con año si no es el actual). */
function etiquetaDia(iso: string) {
  const hoy = todayIso()
  const ayer = toIsoDate(new Date(Date.now() - 86_400_000))
  if (iso === hoy) return "Hoy"
  if (iso === ayer) return "Ayer"
  const fecha = parseIsoDate(iso)
  const mismoAnio = fecha.getFullYear() === new Date().getFullYear()
  return fecha.toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(mismoAnio ? {} : { year: "numeric" }),
  })
}

export default function RecentTransactions({ transactions, onDelete, onEdit, shared = [] }: Props) {
  const compartidoPorTx = useMemo(() => new Map(shared.map(s => [s.transaccionId, s])), [shared])

  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("todos")
  const [categoryFilter, setCategoryFilter] = useState("todas")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [limite, setLimite] = useState(PAGINA)

  const categories = useMemo(
    () => Array.from(new Set(transactions.map(t => t.category))).sort(),
    [transactions]
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return transactions
      .filter(t => {
        if (typeFilter !== "todos" && t.type !== typeFilter) return false
        if (categoryFilter !== "todas" && t.category !== categoryFilter) return false
        if (dateFrom && t.date < dateFrom) return false
        if (dateTo && t.date > dateTo) return false
        if (term) {
          const haystack = `${t.category} ${t.description ?? ""}`.toLowerCase()
          if (!haystack.includes(term)) return false
        }
        return true
      })
      // Orden por fecha del movimiento (no por fecha de carga).
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [transactions, search, typeFilter, categoryFilter, dateFrom, dateTo])

  // Agrupado por día, con el neto de cada día.
  const porDia = useMemo(() => {
    const grupos: { fecha: string; items: transactions[]; neto: number }[] = []
    for (const t of filtered.slice(0, limite)) {
      let grupo = grupos[grupos.length - 1]
      if (!grupo || grupo.fecha !== t.date) {
        grupo = { fecha: t.date, items: [], neto: 0 }
        grupos.push(grupo)
      }
      grupo.items.push(t)
      grupo.neto += t.type === "ingreso" ? t.amount : -t.amount
    }
    return grupos
  }, [filtered, limite])

  // Al cambiar los filtros se vuelve a la primera página.
  useEffect(() => setLimite(PAGINA), [search, typeFilter, categoryFilter, dateFrom, dateTo])

  const hasActiveFilters = search || typeFilter !== "todos" || categoryFilter !== "todas" || dateFrom || dateTo

  const clearFilters = () => {
    setSearch("")
    setTypeFilter("todos")
    setCategoryFilter("todas")
    setDateFrom("")
    setDateTo("")
  }

  return (
    <section className="rounded-2xl border border-slate-100 bg-white shadow-sm flex flex-col lg:max-h-[44rem]">
      <div className="p-5 md:p-6 pb-4 space-y-3 border-b border-slate-100">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Movimientos</h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {filtered.length === transactions.length
              ? `${transactions.length} en total`
              : `${filtered.length} de ${transactions.length}`}
          </span>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por categoría o descripción"
            aria-label="Buscar movimientos"
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="Tipo de movimiento" className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
            {TIPOS.map(tipo => (
              <button
                key={tipo.id}
                type="button"
                role="radio"
                aria-checked={typeFilter === tipo.id}
                onClick={() => setTypeFilter(tipo.id)}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  typeFilter === tipo.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {tipo.label}
              </button>
            ))}
          </div>

          <select
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            aria-label="Categoría"
            className={`${CONTROL} text-xs max-w-[11rem]`}
          >
            <option value="todas">Todas las categorías</option>
            {categories.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            Desde
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className={`${CONTROL} text-xs`} />
          </label>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            Hasta
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className={`${CONTROL} text-xs`} />
          </label>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-lg text-xs px-2 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="w-3.5 h-3.5" aria-hidden /> Limpiar
            </button>
          )}
        </div>
      </div>

      <div className="relative min-h-0 flex-1 lg:overflow-y-auto">
        {porDia.length === 0 ? (
          <p className="text-center text-slate-500 text-sm py-12 px-6">
            {transactions.length === 0
              ? "Todavía no cargaste movimientos. Usá el formulario para registrar el primero."
              : "Ningún movimiento coincide con los filtros."}
          </p>
        ) : (
          porDia.map(grupo => (
            <div key={grupo.fecha}>
              <div className="sticky top-0 z-10 flex items-baseline justify-between gap-3 bg-slate-50/95 px-5 md:px-6 py-1.5 text-xs border-b border-slate-100">
                <span className="font-medium text-slate-600 first-letter:uppercase">{etiquetaDia(grupo.fecha)}</span>
                <span className="tabular-nums text-slate-500">
                  {grupo.neto >= 0 ? "+" : "−"}
                  {formatArs(Math.abs(grupo.neto))}
                </span>
              </div>
              <ul className="divide-y divide-slate-100">
                {grupo.items.map(t => (
                  <li key={t.id} className="group flex items-center gap-3 px-5 md:px-6 py-3 hover:bg-slate-50/70">
                    <span
                      className={`size-2 shrink-0 rounded-full ${t.type === "ingreso" ? "bg-emerald-600" : "bg-rose-500"}`}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">{t.category}</p>
                      {t.description && <p className="text-xs text-slate-500 truncate">{t.description}</p>}
                      {compartidoPorTx.has(t.id) && (() => {
                        const c = compartidoPorTx.get(t.id)!
                        return (
                          <p
                            className={`mt-1 inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${
                              c.cobradoAt ? "bg-slate-100 text-slate-500" : "bg-amber-50 text-amber-800"
                            }`}
                          >
                            <Users className="w-3 h-3 shrink-0" aria-hidden />
                            <span className="truncate">
                              {c.persona} {c.cobradoAt ? "te devolvió" : "te debe"} {formatArs(c.monto)}
                            </span>
                          </p>
                        )
                      })()}
                    </div>
                    <p
                      className={`shrink-0 text-sm font-semibold tabular-nums ${
                        t.type === "ingreso" ? "text-emerald-700" : "text-slate-900"
                      }`}
                    >
                      <span className="sr-only">{t.type === "ingreso" ? "Ingreso" : "Egreso"} </span>
                      {t.type === "ingreso" ? "+" : "−"}
                      {formatArs(t.amount)}
                    </p>
                    <div className="flex shrink-0 gap-0.5 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => onEdit(t)}
                        className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                        aria-label={`Editar ${t.category}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(t)}
                        className="p-1.5 rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                        aria-label={`Eliminar ${t.category}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
        {filtered.length > limite && (
          <div className="p-4 text-center border-t border-slate-100">
            <button
              type="button"
              onClick={() => setLimite(l => l + PAGINA)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              Mostrar más ({filtered.length - limite} restantes)
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
