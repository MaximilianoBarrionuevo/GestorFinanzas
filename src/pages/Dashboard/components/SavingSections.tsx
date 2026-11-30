import { useState } from "react"
import { PiggyBank, Wallet } from "lucide-react"
import type { savingsBalance } from "../../../types/types"
import { formatArs } from "../../../lib/Finance"

type Props = {
  savings: savingsBalance
  loading: boolean
  availableBalance: number
  onUsdPurchase: (arsCost: number, usdAmount: number, exchangeRate: number) => Promise<boolean>
  onUpdateSavings: (balances: { ARS: number; USD: number }) => Promise<boolean>
}

type Currency = "ARS" | "USD"
type MovementType = "deposit" | "withdraw"

export default function SavingsSection({ savings, loading, availableBalance, onUsdPurchase, onUpdateSavings }: Props) {
  const [currency, setCurrency] = useState<Currency>("ARS")
  const [movementType, setMovementType] = useState<MovementType>("deposit")
  const [amount, setAmount] = useState<number>(0)
  const [exchangeRate, setExchangeRate] = useState<number>(0)
  const [error, setError] = useState<string>("")
  const [saving, setSaving] = useState(false)

  const isUsdPurchase = currency === "USD" && movementType === "deposit" && exchangeRate > 0

  const applyMovement = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (!amount || amount <= 0) {
      setError("Ingresá un monto válido")
      return
    }

    if (currency === "USD" && movementType === "deposit" && exchangeRate < 0) {
      setError("La TCR no puede ser negativa")
      return
    }

    const nextBalances = { ARS: savings.ARS, USD: savings.USD }

    if (currency === "USD" && movementType === "deposit" && exchangeRate > 0) {
      const arsCost = amount * exchangeRate

      if (availableBalance < arsCost) {
        setError("No tenés saldo suficiente para comprar esos dólares")
        return
      }

      const registered = await onUsdPurchase(arsCost, amount, exchangeRate)
      if (!registered) {
        setError("No se pudo registrar el gasto de compra de USD")
        return
      }

      nextBalances.USD += amount
    } else {
      const current = nextBalances[currency]
      const nextValue = movementType === "deposit" ? current + amount : current - amount

      if (nextValue < 0) {
        setError("No podés retirar más de lo que tenés ahorrado")
        return
      }

      nextBalances[currency] = nextValue
    }

    try {
      setSaving(true)
      const ok = await onUpdateSavings(nextBalances)
      if (!ok) {
        setError("No se pudo guardar el movimiento")
        return
      }
      setAmount(0)
      setExchangeRate(0)
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-100 bg-white shadow-sm p-5 md:p-6">
        <p className="text-gray-500">Cargando ahorros...</p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-slate-100 bg-white shadow-sm p-5 md:p-6 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 inline-flex items-center gap-2">
            <PiggyBank className="w-4 h-4 text-emerald-700" aria-hidden /> Ahorros
          </h2>
          <p className="text-sm text-slate-500">Plata apartada de tu saldo disponible.</p>
        </div>
        <dl className="flex gap-8 tabular-nums">
          <div>
            <dt className="text-xs text-slate-500">En pesos</dt>
            <dd className="text-xl font-semibold text-slate-900">{formatArs(savings.ARS)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">En dólares</dt>
            <dd className="text-xl font-semibold text-slate-900">USD {savings.USD.toLocaleString("es-AR")}</dd>
          </div>
        </dl>
      </div>

      <p className="text-xs text-slate-500 tabular-nums">
        Disponible para ahorrar o comprar dólares: <span className="font-medium text-slate-700">{formatArs(availableBalance)}</span>
      </p>

      <form onSubmit={applyMovement} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Moneda</label>
          <select
            value={currency}
            onChange={e => setCurrency(e.target.value as Currency)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-200"
            disabled={saving}
          >
            <option value="ARS">Pesos (ARS)</option>
            <option value="USD">Dólares (USD)</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Movimiento</label>
          <select
            value={movementType}
            onChange={e => setMovementType(e.target.value as MovementType)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-200"
            disabled={saving}
          >
            <option value="deposit">Agregar ahorro</option>
            <option value="withdraw">Retirar</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Monto</label>
          <input
            type="number"
            min={0}
            step="0.01"
            value={amount || ""}
            onChange={e => setAmount(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-200"
            placeholder={currency === "USD" ? "Ej: 100" : "Ej: 10000"}
            disabled={saving}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">TCR (opcional)</label>
          <input
            type="number"
            min={0}
            step="0.01"
            value={exchangeRate || ""}
            onChange={e => setExchangeRate(Number(e.target.value))}
            disabled={currency !== "USD" || movementType !== "deposit" || saving}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-200 disabled:bg-gray-100 disabled:text-gray-400"
            placeholder="Ej: 1300"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="h-10 bg-[#2E6F40] text-white rounded-lg hover:bg-[#1f4e2a] transition inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <Wallet className="w-4 h-4" />
          {saving ? "Guardando..." : "Guardar"}
        </button>
      </form>

      {isUsdPurchase && (
        <p className="text-sm text-gray-600">
          Compra estimada: USD {amount.toLocaleString("en-US")} x ${exchangeRate.toLocaleString("es-AR")} =
          {" "}<strong>${(amount * exchangeRate).toLocaleString("es-AR")}</strong> (se descuenta del saldo)
        </p>
      )}

      {error && <p className="text-sm text-rose-700">{error}</p>}
    </div>
  )
}