import { describe, expect, it } from "vitest"
import type { cardExpense, creditCard, investmentPosition } from "../types/types"
import {
  buildCardCycleSummary,
  calcPeriodTotals,
  calcEstadoServicio,
  calcNetWorth,
  calcProximaFecha,
  todayIso,
} from "./Finance"

describe("fechas locales", () => {
  it("todayIso usa la fecha local aunque en UTC ya sea el día siguiente", () => {
    // 30/11 a las 23:30 hora local
    expect(todayIso(new Date(2026, 10, 30, 23, 30))).toBe("2026-11-30")
  })

  it("calcEstadoServicio cuenta días contra la fecha local", () => {
    const noche = new Date(2026, 10, 30, 22, 0)
    expect(calcEstadoServicio("2026-12-01", noche)).toEqual({ estado: "por_vencer", diffDays: 1 })
    expect(calcEstadoServicio("2026-11-30", noche)).toEqual({ estado: "por_vencer", diffDays: 0 })
    expect(calcEstadoServicio("2026-11-29", noche)).toEqual({ estado: "vencido", diffDays: -1 })
  })
})

describe("calcProximaFecha", () => {
  it("no desborda a fin de mes", () => {
    expect(calcProximaFecha("2026-01-31", "mensual")).toBe("2026-02-28")
    expect(calcProximaFecha("2028-01-31", "mensual")).toBe("2028-02-29") // bisiesto
    expect(calcProximaFecha("2026-03-31", "mensual")).toBe("2026-04-30")
  })

  it("pasa de año y maneja anuales", () => {
    expect(calcProximaFecha("2026-12-15", "mensual")).toBe("2027-01-15")
    expect(calcProximaFecha("2028-02-29", "anual")).toBe("2029-02-28")
    expect(calcProximaFecha("2026-06-10", "anual")).toBe("2027-06-10")
  })

  it("único no cambia", () => {
    expect(calcProximaFecha("2026-06-10", "unico")).toBe("2026-06-10")
  })
})

describe("calcNetWorth", () => {
  const posicion = (valor: number, cantidad = 1): investmentPosition =>
    ({ cantidadTotal: cantidad, costoTotalArs: valor, valorActualArs: valor }) as investmentPosition

  it("no duplica el ahorro ARS y suma los USD convertidos", () => {
    const nw = calcNetWorth(100_000, { ARS: 30_000, USD: 10 }, 1_000, [posicion(50_000)])
    expect(nw.saldoLiquido).toBe(70_000)
    expect(nw.ahorroUsdArs).toBe(10_000)
    expect(nw.patrimonioNeto).toBe(160_000)
    expect(nw.usdSinCotizacion).toBe(false)
  })

  it("avisa cuando no hay cotización para los USD", () => {
    const nw = calcNetWorth(0, { ARS: 0, USD: 10 }, null, [])
    expect(nw.patrimonioNeto).toBe(0)
    expect(nw.usdSinCotizacion).toBe(true)
  })

  it("ignora posiciones cerradas al decidir si está a valor actual", () => {
    const cerrada = { cantidadTotal: 0, costoTotalArs: 0, valorActualArs: null } as investmentPosition
    expect(calcNetWorth(0, { ARS: 0, USD: 0 }, null, [cerrada]).patrimonioAValorActual).toBe(true)
  })
})

describe("buildCardCycleSummary", () => {
  // Cierre el 20, vence el 5.
  const tarjeta = (ultimoCicloPagado: number | null = null): creditCard => ({
    id: "t1",
    user_id: "u",
    nombre: "Visa",
    banco: null,
    cupo: 100_000,
    diaCierre: 20,
    diaVencimiento: 5,
    ultimoCicloPagado,
    created_at: "",
  })
  const gasto = (id: string, fechaCompra: string, montoTotal: number, cuotasTotal = 1): cardExpense => ({
    id,
    user_id: "u",
    tarjetaId: "t1",
    descripcion: id,
    montoTotal,
    cuotasTotal,
    fechaCompra,
    created_at: "",
  })
  const gastos = [
    gasto("cerrado", "2026-11-10", 1_000), // ciclo que cerró el 20/11
    gasto("abierto", "2026-11-25", 500), // ciclo que cierra el 20/12
    gasto("cuotas", "2026-10-05", 3_000, 3), // cuotas en ciclos oct, nov y dic
  ]
  const hoy = new Date(2026, 10, 30) // 30/11
  const cicloNov = 2026 * 12 + 10

  it("entre el cierre y el vencimiento muestra el resumen cerrado como 'a pagar'", () => {
    const s = buildCardCycleSummary(tarjeta(), gastos, hoy)
    expect(s.resumenAPagar).toBe(2_000) // 1000 + cuota 2/3
    expect(s.fechaCierreAPagar).toBe("2026-11-20")
    expect(s.fechaVencimientoAPagar).toBe("2026-12-05")
    expect(s.cicloAPagar).toBe(cicloNov)
    expect(s.resumenAPagarPagado).toBe(false)

    expect(s.resumenActual).toBe(1_500) // 500 + cuota 3/3
    expect(s.fechaCierreActual).toBe("2026-12-20")
    expect(s.fechaVencimientoActual).toBe("2027-01-05")

    expect(s.deudaPendiente).toBe(3_500)
    expect(s.cupoDisponible).toBe(96_500)
  })

  it("después de pagar, el resumen cerrado sale de la deuda pero el ciclo abierto queda", () => {
    const s = buildCardCycleSummary(tarjeta(cicloNov), gastos, hoy)
    expect(s.resumenAPagar).toBe(0)
    expect(s.resumenAPagarPagado).toBe(true)
    expect(s.resumenActual).toBe(1_500)
    expect(s.deudaPendiente).toBe(1_500)
  })

  it("acumula ciclos cerrados que quedaron sin pagar", () => {
    const cicloSep = 2026 * 12 + 8
    // Último pago: ciclo de septiembre -> octubre y noviembre siguen impagos.
    const s = buildCardCycleSummary(tarjeta(cicloSep), gastos, hoy)
    expect(s.resumenAPagar).toBe(3_000) // oct: cuota 1 | nov: 1000 + cuota 2
  })

  it("un gasto hecho antes del cierre cae en el ciclo abierto, no en el pagable", () => {
    const s = buildCardCycleSummary(tarjeta(), [gasto("x", "2026-11-10", 1_000)], new Date(2026, 10, 15))
    expect(s.resumenActual).toBe(1_000)
    expect(s.resumenAPagar).toBe(0)
    expect(s.fechaCierreActual).toBe("2026-11-20")
  })
})

describe("calcPeriodTotals con gastos compartidos", () => {
  const t = (type: "ingreso" | "egreso", amount: number, category: string) => ({
    id: category + amount,
    user_id: "u",
    amount,
    category,
    description: "",
    date: "2026-11-10",
    type,
  })

  it("un reintegro resta de egresos y no cuenta como ingreso", () => {
    const r = calcPeriodTotals([
      t("ingreso", 1_000_000, "Sueldo"),
      t("egreso", 200_000, "Supermercado"),
      t("ingreso", 100_000, "Reintegro"),
    ])
    expect(r.ingresos).toBe(1_000_000)
    expect(r.egresos).toBe(100_000)
    expect(r.saldo).toBe(900_000)
    expect(r.tasaAhorro).toBe(90)
  })
})
