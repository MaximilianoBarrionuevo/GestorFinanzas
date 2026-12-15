import { useEffect, useState } from "react"
import { AlertTriangle, Eye, EyeOff, TrendingDown, TrendingUp } from "lucide-react"
import { calcEstadoServicio, formatArs } from "../../../lib/Finance"
import type { NetWorthSummary } from "../../../lib/Finance"
import type { services } from "../../../types/types"

type Props = {
  netWorth: NetWorthSummary
  ingresosMes: number
  egresosMes: number
  ingresosMesAnterior: number
  egresosMesAnterior: number
  tasaAhorro: number | null
  proximoServicio: services | null
}

const formatFecha = (dateStr: string) => {
  const [year, month, day] = dateStr.split("-")
  return `${day}/${month}/${year}`
}

// Colores de la composición del patrimonio (validados contra el fondo oscuro del bloque).
const COMPOSICION = {
  liquido: "#199e70",
  ahorroArs: "#3987e5",
  ahorroUsd: "#c98500",
  inversiones: "#9085e9",
} as const

const OCULTAR_KEY = "cashflow:ocultarSaldos"
const MONTO_OCULTO = "$ ••••••"

/** Preferencia "ocultar montos", recordada en este dispositivo. */
function useOcultarSaldos() {
  const [oculto, setOculto] = useState(() => {
    try {
      return localStorage.getItem(OCULTAR_KEY) === "1"
    } catch {
      return false
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(OCULTAR_KEY, oculto ? "1" : "0")
    } catch {
      /* sin localStorage (modo privado): solo vale para esta sesión */
    }
  }, [oculto])
  return [oculto, setOculto] as const
}

/** Variación % contra el mismo tramo del mes anterior. `subirEsBueno` define el color. */
function Variacion({ actual, anterior, subirEsBueno }: { actual: number; anterior: number; subirEsBueno: boolean }) {
  if (anterior <= 0) return <p className="text-xs text-slate-400 mt-1">Sin datos del mes anterior</p>

  const pct = ((actual - anterior) / anterior) * 100
  if (Math.abs(pct) < 0.5) return <p className="text-xs text-slate-500 mt-1">Igual que el mes anterior</p>

  const sube = pct > 0
  const bueno = sube === subirEsBueno
  const Icon = sube ? TrendingUp : TrendingDown

  return (
    <p className={`text-xs mt-1 inline-flex items-center gap-1 tabular-nums ${bueno ? "text-emerald-700" : "text-rose-700"}`}>
      <Icon className="w-3.5 h-3.5" aria-hidden />
      {sube ? "+" : "−"}
      {Math.abs(pct).toFixed(0)}%<span className="text-slate-500">vs. mes anterior</span>
    </p>
  )
}

export default function SummaryCards({
  netWorth,
  ingresosMes,
  egresosMes,
  ingresosMesAnterior,
  egresosMesAnterior,
  tasaAhorro,
  proximoServicio,
}: Props) {
  const [oculto, setOculto] = useOcultarSaldos()
  const monto = (n: number) => (oculto ? MONTO_OCULTO : formatArs(n))

  const partes = [
    { key: "liquido", label: "Líquido disponible", valor: netWorth.saldoLiquido, color: COMPOSICION.liquido },
    { key: "ahorroArs", label: "Ahorro en pesos", valor: netWorth.ahorroArs, color: COMPOSICION.ahorroArs },
    {
      key: "ahorroUsd",
      label: "Ahorro en dólares",
      valor: netWorth.ahorroUsdArs ?? 0,
      detalle: oculto ? "USD ••••" : `USD ${netWorth.ahorroUsd.toLocaleString("es-AR")}`,
      color: COMPOSICION.ahorroUsd,
    },
    { key: "inversiones", label: "Inversiones", valor: netWorth.valorInversiones, color: COMPOSICION.inversiones },
  ]
  const totalPositivo = partes.reduce((acc, p) => acc + Math.max(0, p.valor), 0)

  const tasaColor =
    tasaAhorro === null
      ? "text-slate-400"
      : tasaAhorro >= 20
      ? "text-emerald-700"
      : tasaAhorro >= 0
      ? "text-amber-700"
      : "text-rose-700"

  const estadoServicio = proximoServicio ? calcEstadoServicio(proximoServicio.proximo_pago) : null
  const textoVencimiento = !estadoServicio
    ? ""
    : estadoServicio.diffDays < 0
    ? `Vencido hace ${Math.abs(estadoServicio.diffDays)} ${Math.abs(estadoServicio.diffDays) === 1 ? "día" : "días"}`
    : estadoServicio.diffDays === 0
    ? "Vence hoy"
    : `Vence en ${estadoServicio.diffDays} ${estadoServicio.diffDays === 1 ? "día" : "días"}`

  return (
    <div className="space-y-4">
      {/* Líquido disponible (lo que podés gastar) + composición del patrimonio */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0f2a22] to-[#0a1f19] text-white shadow-lg shadow-emerald-950/20 p-6 md:p-8">
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="flex items-center gap-1.5 text-sm font-medium text-emerald-100/80">
                <span className="size-2 shrink-0 rounded-sm" style={{ background: COMPOSICION.liquido }} aria-hidden />
                Líquido disponible
              </h2>
              <button
                type="button"
                onClick={() => setOculto(o => !o)}
                aria-pressed={oculto}
                aria-label={oculto ? "Mostrar montos" : "Ocultar montos"}
                title={oculto ? "Mostrar montos" : "Ocultar montos"}
                className="-my-1 rounded-md p-1 text-emerald-100/60 hover:bg-white/10 hover:text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                {oculto ? <EyeOff className="w-4 h-4" aria-hidden /> : <Eye className="w-4 h-4" aria-hidden />}
              </button>
            </div>
            <p
              className={`text-4xl md:text-5xl font-bold tracking-tight tabular-nums mt-1 ${
                netWorth.saldoLiquido < 0 && !oculto ? "text-rose-300" : ""
              }`}
            >
              {monto(netWorth.saldoLiquido)}
            </p>
          </div>
          {netWorth.cotizacionUsd != null && (
            <p className="text-xs text-emerald-100/60 tabular-nums">
              Dólar MEP {formatArs(netWorth.cotizacionUsd)}
            </p>
          )}
        </div>

        {/* Barra de composición */}
        {totalPositivo > 0 && (
          <div className="mt-6 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {partes
              .filter(p => p.valor > 0)
              .map(p => (
                <div
                  key={p.key}
                  className="h-full first:rounded-l-full last:rounded-r-full"
                  style={{ width: `${(p.valor / totalPositivo) * 100}%`, background: p.color }}
                />
              ))}
          </div>
        )}

        <dl className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-4">
          <div className="min-w-0">
            <dt className="text-xs text-emerald-100/70">Patrimonio neto</dt>
            <dd className="mt-0.5 font-semibold tabular-nums text-white">{monto(netWorth.patrimonioNeto)}</dd>
          </div>
          {partes.filter(p => p.key !== "liquido").map(p => (
            <div key={p.key} className="min-w-0">
              <dt className="flex items-center gap-1.5 text-xs text-emerald-100/70">
                <span className="size-2 shrink-0 rounded-sm" style={{ background: p.color }} />
                {p.label}
              </dt>
              <dd className={`mt-0.5 font-semibold tabular-nums ${p.valor < 0 ? "text-rose-300" : "text-white"}`}>
                {p.key === "ahorroUsd" && netWorth.ahorroUsdArs == null ? p.detalle : monto(p.valor)}
                {p.key === "ahorroUsd" && netWorth.ahorroUsdArs != null && netWorth.ahorroUsd > 0 && (
                  <span className="block text-xs font-normal text-emerald-100/60">{p.detalle}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>

        {(!netWorth.patrimonioAValorActual || netWorth.usdSinCotizacion || netWorth.saldoLiquido < 0) && (
          <ul className="mt-5 space-y-1 border-t border-white/10 pt-4 text-xs text-emerald-100/70">
            {!netWorth.patrimonioAValorActual && (
              <li>Algunas inversiones están a precio de compra: actualizá su valor en "Ahorro e inversión".</li>
            )}
            {netWorth.usdSinCotizacion && (
              <li className="text-amber-200">
                No pudimos obtener la cotización del dólar: tus USD no están sumados al patrimonio.
              </li>
            )}
            {netWorth.saldoLiquido < 0 && (
              <li className="text-amber-200 inline-flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden />
                Tu ahorro en pesos supera lo que registraste como ingresos. Si ya tenías ese ahorro antes de usar la
                app, cargá un ingreso "Saldo inicial".
              </li>
            )}
          </ul>
        )}
      </section>

      {/* Métricas del mes */}
      <section
        aria-label="Este mes"
        className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-2xl border border-slate-200/70 bg-slate-100 shadow-sm [&>*]:bg-white [&>*]:p-4 md:[&>*]:p-5"
      >
        <div>
          <h3 className="text-sm text-slate-500">Ingresos del mes</h3>
          <p className="text-xl md:text-2xl font-semibold mt-1 text-slate-900 tabular-nums">{monto(ingresosMes)}</p>
          <Variacion actual={ingresosMes} anterior={ingresosMesAnterior} subirEsBueno />
        </div>

        <div>
          <h3 className="text-sm text-slate-500">Egresos del mes</h3>
          <p className="text-xl md:text-2xl font-semibold mt-1 text-slate-900 tabular-nums">{monto(egresosMes)}</p>
          <Variacion actual={egresosMes} anterior={egresosMesAnterior} subirEsBueno={false} />
        </div>

        <div>
          <h3 className="text-sm text-slate-500">Tasa de ahorro</h3>
          <p className={`text-xl md:text-2xl font-semibold mt-1 tabular-nums ${tasaColor}`}>
            {tasaAhorro === null ? "—" : `${tasaAhorro.toFixed(0)}%`}
          </p>
          <p className="text-xs text-slate-500 mt-1">De lo que ingresó, lo que no gastaste</p>
        </div>

        <div className="min-w-0">
          <h3 className="text-sm text-slate-500">Próximo vencimiento</h3>
          {proximoServicio && estadoServicio ? (
            <>
              <p className="text-base md:text-lg font-semibold mt-1 text-slate-900 leading-snug line-clamp-2 break-words">
                {proximoServicio.nombre}
                <span className="ml-1.5 text-sm font-normal text-slate-500 tabular-nums">
                  {formatArs(proximoServicio.monto)}
                </span>
              </p>
              <p
                className={`text-xs mt-1 font-medium ${
                  estadoServicio.estado === "vencido"
                    ? "text-rose-700"
                    : estadoServicio.estado === "por_vencer"
                    ? "text-amber-700"
                    : "text-slate-500"
                }`}
                title={formatFecha(proximoServicio.proximo_pago)}
              >
                {textoVencimiento}
              </p>
            </>
          ) : (
            <p className="text-xl md:text-2xl font-semibold mt-1 text-slate-400">—</p>
          )}
        </div>
      </section>
    </div>
  )
}
