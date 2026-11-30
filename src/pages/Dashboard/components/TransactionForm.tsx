import { useState } from "react"
import type { transactions } from "../../../types/types"
import { formatArs, todayIso } from "../../../lib/Finance"
import { DollarSign, Calendar, FileText, Tag, ArrowDownCircle, ArrowUpCircle, Users, User } from "lucide-react"

type NewTransaction = Omit<transactions, "id" | "user_id">

export type SharedPart = { persona: string; monto: number }

type TransactionFormProps = {
  onAdd: (transaction: NewTransaction, compartido?: SharedPart) => void | Promise<void>
  /** Personas con las que ya compartiste gastos (la primera es la más reciente). */
  personas?: string[]
}

export default function TransactionForm({ onAdd, personas = [] }: TransactionFormProps) {
  const [compartido, setCompartido] = useState(false)
  const [persona, setPersona] = useState("")
  const [montoCompartido, setMontoCompartido] = useState("")
  const [amount, setAmount] = useState(0)
  const [category, setCategory] = useState("")
  const [description, setDescription] = useState("")
  const [date, setDate] = useState(todayIso)
  const [type, setType] = useState<"ingreso" | "egreso">("egreso")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  const esCompartido = compartido && type === "egreso"
  // Vacío = mitad y mitad.
  const parteQueTeDeben = montoCompartido.trim() === "" ? Math.round((amount / 2) * 100) / 100 : Number(montoCompartido)

  const toggleCompartido = () => {
    setCompartido(c => {
      // Al activarlo, sugerimos la última persona con la que compartiste.
      if (!c && !persona && personas[0]) setPersona(personas[0])
      return !c
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (!category || !date) {
      setError("Completá la categoría y la fecha")
      return
    }

    if (!amount || amount <= 0) {
      setError("Ingresá un monto mayor a cero")
      return
    }

    let parte: SharedPart | undefined
    if (esCompartido) {
      if (!persona.trim()) {
        setError("Escribí con quién compartiste el gasto")
        return
      }
      if (parteQueTeDeben <= 0 || parteQueTeDeben > amount) {
        setError("Lo que te deben tiene que ser mayor a cero y no superar el total")
        return
      }
      parte = { persona: persona.trim(), monto: parteQueTeDeben }
    }

    setSaving(true)
    await onAdd({ amount, category, description, date, type }, parte)
    setSaving(false)

    setCompartido(false)
    setMontoCompartido("")

    setAmount(0)
    setCategory("")
    setDescription("")
    setDate(todayIso())
    setType("egreso")
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl border border-slate-100 bg-white shadow-sm p-5 md:p-6 space-y-5"
    >
      <h2 className="text-lg font-semibold text-slate-900">
        Nuevo movimiento
      </h2>

      {/* Tipo */}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1.5">Tipo</label>
        <div role="radiogroup" aria-label="Tipo" className="flex gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            role="radio"
            aria-checked={type === "egreso"}
            onClick={() => setType("egreso")}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              type === "egreso" ? "bg-white text-rose-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <ArrowDownCircle className="w-4 h-4" /> Egreso
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={type === "ingreso"}
            onClick={() => setType("ingreso")}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              type === "ingreso" ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <ArrowUpCircle className="w-4 h-4" /> Ingreso
          </button>
        </div>
      </div>

      {/* Monto */}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">
          Monto
        </label>
        <div className="flex items-center border border-slate-200 rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-emerald-200">
          <DollarSign className="w-5 h-5 text-slate-400 mr-2" />
          <input
            type="number"
            min={0}
            step="0.01"
            placeholder="Ej: 5000"
            value={amount || ""}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="flex-1 outline-none text-sm"
          />
        </div>
      </div>

      {/* Categoría */}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">
          Categoría
        </label>
        <div className="flex items-center border border-slate-200 rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-emerald-200">
          <Tag className="w-5 h-5 text-slate-400 mr-2" />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="flex-1 outline-none text-sm bg-transparent"
          >
            <option value="">Seleccionar categoría</option>
            <option value="Sueldo">Sueldo</option>
            <option value="Gimnasio">Gimnasio</option>
            <option value="Comida">Comida</option>
            <option value="Casino">Casino</option>
            <option value="Varios">Varios</option>
            <option value="Indumentaria">Indumentaria</option>
            <option value="Almacén">Almacén</option>
            <option value="Transporte">Transporte</option>
            <option value="Servicios">Servicios</option>
            <option value="Entretenimiento">Entretenimiento</option>
            <option value="Ahorro/Inversión">Ahorro/Inversión</option>
          </select>
        </div>
      </div>

      {/* Descripción */}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">
          Descripción
        </label>
        <div className="flex items-center border border-slate-200 rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-emerald-200">
          <FileText className="w-5 h-5 text-slate-400 mr-2" />
          <input
            type="text"
            placeholder="Ej: Pago de luz"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="flex-1 outline-none text-sm"
          />
        </div>
      </div>

      {/* Fecha */}
      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">
          Fecha
        </label>
        <div className="flex items-center border border-slate-200 rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-emerald-200">
          <Calendar className="w-5 h-5 text-slate-400 mr-2" />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="flex-1 outline-none text-sm"
          />
        </div>
      </div>

      {/* Gasto compartido (solo egresos) */}
      {type === "egreso" && (
        <div className={`rounded-xl border transition-colors ${esCompartido ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200"}`}>
          <label className="flex cursor-pointer items-center gap-3 px-3.5 py-3">
            <Users className="w-4 h-4 shrink-0 text-slate-500" aria-hidden />
            <span className="flex-1">
              <span className="block text-sm font-medium text-slate-800">Gasto compartido</span>
              <span className="block text-xs text-slate-500">Pagaste vos y otra persona te devuelve una parte</span>
            </span>
            <input type="checkbox" checked={compartido} onChange={toggleCompartido} className="peer sr-only" />
            <span
              aria-hidden
              className="relative h-5 w-9 shrink-0 rounded-full bg-slate-300 transition-colors peer-checked:bg-[#2E6F40] peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-400 after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform peer-checked:after:translate-x-4"
            />
          </label>

          {esCompartido && (
            <div className="grid grid-cols-1 gap-3 border-t border-emerald-100 px-3.5 pb-3.5 pt-3 sm:grid-cols-2">
              <div>
                <label htmlFor="compartido-persona" className="block text-xs font-medium text-slate-700 mb-1">
                  Con quién
                </label>
                <div className="flex items-center border border-slate-200 bg-white rounded-lg px-2.5 py-2 focus-within:ring-2 focus-within:ring-emerald-200">
                  <User className="w-4 h-4 text-slate-400 mr-2" aria-hidden />
                  <input
                    id="compartido-persona"
                    type="text"
                    list="compartido-personas"
                    placeholder="Nombre"
                    value={persona}
                    onChange={e => setPersona(e.target.value)}
                    className="min-w-0 flex-1 outline-none text-sm"
                  />
                  <datalist id="compartido-personas">
                    {personas.map(p => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
              </div>
              <div>
                <label htmlFor="compartido-monto" className="block text-xs font-medium text-slate-700 mb-1">
                  Te devuelve
                </label>
                <div className="flex items-center border border-slate-200 bg-white rounded-lg px-2.5 py-2 focus-within:ring-2 focus-within:ring-emerald-200">
                  <DollarSign className="w-4 h-4 text-slate-400 mr-2" aria-hidden />
                  <input
                    id="compartido-monto"
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="La mitad"
                    value={montoCompartido}
                    onChange={e => setMontoCompartido(e.target.value)}
                    className="min-w-0 flex-1 outline-none text-sm"
                  />
                </div>
              </div>
              {amount > 0 && parteQueTeDeben > 0 && parteQueTeDeben <= amount && (
                <p className="sm:col-span-2 text-xs text-slate-600 tabular-nums">
                  {persona.trim() || "La otra persona"} te debe{" "}
                  <span className="font-semibold text-slate-900">{formatArs(parteQueTeDeben)}</span>
                  {" · "}tu parte: {formatArs(amount - parteQueTeDeben)}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {error && <p className="text-sm text-rose-700">{error}</p>}

      {/* Botón */}
      <button
        type="submit"
        disabled={saving}
        className="w-full bg-[#2E6F40] text-white py-2.5 rounded-xl hover:bg-[#1f4e2a] transition-colors font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 disabled:opacity-60"
      >
        {saving ? "Agregando..." : "Agregar"}
      </button>
    </form>
  )
}
