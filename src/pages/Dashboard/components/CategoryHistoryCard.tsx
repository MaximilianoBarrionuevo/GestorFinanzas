import { useEffect, useState } from "react"
import { History } from "lucide-react"
import type { transactions } from "../../../types/types"
import { formatArs } from "../../../lib/Finance"

type Props = {
    transactions: transactions[]
}

export default function CategoryHistoryCard({ transactions }: Props) {
    // Obtener todas las categorías disponibles
    const categories = Array.from(new Set(transactions.map(t => t.category))).sort()

    const [selectedCat, setSelectedCat] = useState<string>("")

    // Si la categoría seleccionada ya no existe (o todavía no había ninguna
    // cuando se montó el componente), sincronizarla con la primera disponible.
    useEffect(() => {
        if (categories.length > 0 && !categories.includes(selectedCat)) {
            setSelectedCat(categories[0])
        }
    }, [categories, selectedCat])

    // Filtrar histórico completo por categoría
    const filtered = transactions.filter(t => t.category === selectedCat)

    const totalIngresos = filtered
        .filter(t => t.type === "ingreso")
        .reduce((a, t) => a + t.amount, 0)

    const totalEgresos = filtered
        .filter(t => t.type === "egreso")
        .reduce((a, t) => a + Math.abs(t.amount), 0)

    const balance = totalIngresos - totalEgresos

    if (categories.length === 0) {
        return (
            <div className="rounded-2xl border border-slate-100 bg-white shadow-sm p-5 md:p-6">
                <h2 className="text-lg font-semibold text-slate-900 inline-flex items-center gap-2">
                    <History className="w-4 h-4 text-emerald-600" /> Balance histórico por categoría
                </h2>
                <p className="text-sm text-slate-400 text-center py-6">
                    Todavía no hay movimientos para agrupar por categoría.
                </p>
            </div>
        )
    }

    return (
        <div className="rounded-2xl border border-slate-100 bg-white shadow-sm p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="text-lg font-semibold text-slate-900 inline-flex items-center gap-2">
                    <History className="w-4 h-4 text-emerald-600" /> Balance histórico por categoría
                </h2>

                <select
                    value={selectedCat}
                    onChange={e => setSelectedCat(e.target.value)}
                    className="max-w-full rounded-lg border border-slate-200 text-sm px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-200"
                >
                    {categories.map(cat => (
                        <option key={cat} value={cat}>
                            {cat}
                        </option>
                    ))}
                </select>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 rounded-xl border border-slate-100 tabular-nums">
                <div className="flex sm:block items-baseline justify-between gap-3 px-4 py-3">
                    <dt className="text-sm text-slate-500">Ingresos</dt>
                    <dd className="text-lg font-semibold text-slate-900 sm:mt-0.5">{formatArs(totalIngresos)}</dd>
                </div>
                <div className="flex sm:block items-baseline justify-between gap-3 px-4 py-3">
                    <dt className="text-sm text-slate-500">Egresos</dt>
                    <dd className="text-lg font-semibold text-slate-900 sm:mt-0.5">{formatArs(totalEgresos)}</dd>
                </div>
                <div className="flex sm:block items-baseline justify-between gap-3 px-4 py-3">
                    <dt className="text-sm text-slate-500">Balance</dt>
                    <dd className={`text-lg font-semibold sm:mt-0.5 ${balance >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                        {balance >= 0 ? formatArs(balance) : `−${formatArs(Math.abs(balance))}`}
                    </dd>
                </div>
            </dl>

        </div>
    )
}
