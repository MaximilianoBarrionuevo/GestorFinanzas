import { useState } from "react"
import { AlertCircle, CheckCircle2, Clock, Pencil, Trash2 } from "lucide-react"
import type { services } from "../../../types/types"
import { calcEstadoServicio, calcGastoFijoMensual, formatArs } from "../../../lib/Finance"
import ConfirmDeleteModal from "./ConfirmDeleteModal"

type Props = {
  services: services[]
  onPay: (service: services) => void | Promise<void>
  onEdit: (service: services) => void
  onDelete: (id: string) => void
}

const formatDate = (dateStr: string) => {
  const [year, month, day] = dateStr.split("-")
  return `${day}/${month}/${year}`
}

const FRECUENCIA: Record<services["frecuencia"], string> = {
  mensual: "Mensual",
  anual: "Anual",
  unico: "Pago único",
}

const dias = (n: number) => `${n} ${n === 1 ? "día" : "días"}`

export default function UpcomingServices({ services, onPay, onEdit, onDelete }: Props) {
  const [toDelete, setToDelete] = useState<services | null>(null)
  const [payingId, setPayingId] = useState<string | null>(null)

  const ordenados = [...services].sort((a, b) => a.proximo_pago.localeCompare(b.proximo_pago))
  const gastoFijo = calcGastoFijoMensual(services)
  const vencidos = services.filter(s => calcEstadoServicio(s.proximo_pago).estado === "vencido").length

  const handlePay = async (s: services) => {
    if (!s.id) return
    setPayingId(s.id)
    await onPay(s)
    setPayingId(null)
  }

  return (
    <section className="rounded-2xl border border-slate-100 bg-white shadow-sm">
      <div className="p-5 md:p-6 pb-4 border-b border-slate-100">
        <h2 className="text-lg font-semibold text-slate-900">Próximos vencimientos</h2>
        <p className="text-sm text-slate-500 mt-0.5 tabular-nums">
          Gasto fijo estimado: <span className="font-medium text-slate-700">{formatArs(gastoFijo)}</span> por mes
          {vencidos > 0 && (
            <span className="text-rose-700">
              {" "}
              · {vencidos} {vencidos === 1 ? "vencido" : "vencidos"}
            </span>
          )}
        </p>
      </div>

      {ordenados.length === 0 ? (
        <p className="text-sm text-slate-500 text-center py-12 px-6">
          No tenés servicios cargados. Agregá los que pagás todos los meses para no olvidarte ningún vencimiento.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {ordenados.map(s => {
            const { estado, diffDays } = calcEstadoServicio(s.proximo_pago)
            const estadoUi =
              estado === "vencido"
                ? { Icon: AlertCircle, text: `Vencido hace ${dias(Math.abs(diffDays))}`, className: "text-rose-700" }
                : estado === "por_vencer"
                ? { Icon: Clock, text: diffDays === 0 ? "Vence hoy" : `Vence en ${dias(diffDays)}`, className: "text-amber-700" }
                : { Icon: null, text: `Vence el ${formatDate(s.proximo_pago)}`, className: "text-slate-500" }
            const urgente = estado !== "vigente"

            return (
              <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 md:px-6 py-3.5">
                <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                  <p className="text-sm font-medium text-slate-900 truncate">
                    {s.nombre}
                    <span className="ml-2 text-xs font-normal text-slate-400">{FRECUENCIA[s.frecuencia]}</span>
                  </p>
                  <p className={`mt-0.5 inline-flex items-center gap-1 text-xs font-medium ${estadoUi.className}`}>
                    {estadoUi.Icon && <estadoUi.Icon className="w-3.5 h-3.5" aria-hidden />}
                    <span title={formatDate(s.proximo_pago)}>{estadoUi.text}</span>
                  </p>
                </div>

                <p className="mr-auto sm:mr-0 text-sm font-semibold text-slate-900 tabular-nums">{formatArs(s.monto)}</p>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handlePay(s)}
                    disabled={payingId === s.id}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-60 ${
                      urgente
                        ? "bg-[#2E6F40] text-white hover:bg-[#1f4e2a]"
                        : "border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                    title={
                      s.frecuencia === "unico"
                        ? "Registra el egreso y quita el servicio de la lista"
                        : "Registra el egreso y pasa el vencimiento al próximo período"
                    }
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden />
                    {payingId === s.id ? "Registrando..." : "Marcar pagado"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(s)}
                    className="p-1.5 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    aria-label={`Editar ${s.nombre}`}
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setToDelete(s)}
                    className="p-1.5 rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    aria-label={`Eliminar ${s.nombre}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <ConfirmDeleteModal
        isOpen={toDelete !== null}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete?.id && onDelete(toDelete.id)}
        title={`¿Eliminar "${toDelete?.nombre ?? ""}"?`}
        message="Deja de aparecer en tus vencimientos. Los pagos que ya registraste se mantienen en Movimientos."
      />
    </section>
  )
}
