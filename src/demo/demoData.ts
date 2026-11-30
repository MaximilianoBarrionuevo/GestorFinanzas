/**
 * Datos FICTICIOS para el modo demo. Todas las fechas se calculan relativas
 * a hoy, así la demo siempre se ve "al día" (vencimientos próximos, mes en
 * curso con movimientos, un resumen de tarjeta por pagar, etc).
 *
 * Los montos son coherentes entre sí: las compras de USD, inversiones y
 * pagos de tarjeta también figuran como egresos en Transacciones, igual que
 * cuando se cargan desde la app.
 */
import { currentCardCycleKey, toIsoDate } from "../lib/Finance"

export const DEMO_USER_ID = "demo-user"

type Row = Record<string, unknown>

export function buildDemoData(now = new Date()): Record<string, Row[]> {
  const user_id = DEMO_USER_ID
  let seq = 0
  const id = (prefix: string) => `${prefix}-${++seq}`

  /** Fecha del día `day` hace `monthsAgo` meses (el día se limita al largo del mes). */
  const fecha = (monthsAgo: number, day: number) => {
    const base = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1)
    const ultimo = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate()
    return toIsoDate(new Date(base.getFullYear(), base.getMonth(), Math.min(day, ultimo)))
  }
  const enDias = (dias: number) => toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + dias))
  const yaPaso = (iso: string) => iso <= toIsoDate(now)
  const createdAt = (iso: string) => `${iso}T12:00:00.000Z`

  // --- Transacciones ---------------------------------------------------------
  const transacciones: Row[] = []
  const tx = (date: string, type: "ingreso" | "egreso", amount: number, category: string, description: string) => {
    if (!yaPaso(date)) return null
    const txId = id("tx")
    transacciones.push({ id: txId, user_id, amount, category, description, date, type, created_at: createdAt(date) })
    return txId
  }

  for (const m of [5, 4, 3, 2, 1, 0]) {
    const ajuste = 1 + (5 - m) * 0.03 // los montos suben un poco cada mes (inflación)
    const r = (n: number) => Math.round((n * ajuste) / 100) * 100

    tx(fecha(m, 1), "ingreso", r(2_400_000), "Sueldo", "Sueldo mensual")
    tx(fecha(m, 3), "egreso", r(480_000), "Alquiler", "Alquiler depto")
    tx(fecha(m, 4), "egreso", r(96_500), "Supermercado", "Compra semanal Coto")
    tx(fecha(m, 6), "egreso", r(38_000), "Servicio: Internet Fibertel", "Pago de Internet Fibertel")
    tx(fecha(m, 6), "egreso", r(26_900), "Servicio: Luz Edenor", "Pago de Luz Edenor")
    tx(fecha(m, 7), "egreso", r(185_000), "Tarjeta: Visa Galicia", "Pago resumen Visa Galicia")
    tx(fecha(m, 9), "egreso", r(42_000), "Transporte", "Carga SUBE + nafta")
    tx(fecha(m, 11), "egreso", r(88_200), "Supermercado", "Compra semanal Día")
    tx(fecha(m, 14), "egreso", r(54_000), "Salidas", "Cena con amigos")
    tx(fecha(m, 16), "egreso", r(32_000), "Salud", "Farmacia")
    tx(fecha(m, 18), "egreso", r(102_300), "Supermercado", "Compra mensual Carrefour")
    tx(fecha(m, 21), "egreso", r(29_000), "Servicio: Gimnasio", "Cuota gimnasio")
    tx(fecha(m, 24), "egreso", r(61_500), "Salidas", "Cine + delivery")
    tx(fecha(m, 26), "egreso", r(18_400), "Suscripciones", "Netflix + Spotify")
  }
  // --- Gastos compartidos (con la pareja) -----------------------------------
  // Egresos cargados por el total; acá queda lo que te tienen que devolver.
  const gastosCompartidos: Row[] = []
  const compartido = (txId: string | null, monto: number, cobro?: { fecha: string; txId: string | null }) => {
    if (!txId) return
    gastosCompartidos.push({
      id: id("gc"),
      user_id,
      transaccion_id: txId,
      persona: "Sofi",
      monto,
      cobrado_at: cobro ? `${cobro.fecha}T12:00:00.000Z` : null,
      cobro_transaccion_id: cobro?.txId ?? null,
      created_at: createdAt(fecha(0, 1)),
    })
  }
  // Mes anterior: ya saldado con una transferencia.
  const cenaAnt = tx(fecha(1, 13), "egreso", 84_000, "Salidas", "Cumple de Juli (pagué yo)")
  const superAnt = tx(fecha(1, 22), "egreso", 136_000, "Supermercado", "Compra grande Carrefour")
  const cobroAnt = tx(fecha(1, 28), "ingreso", 110_000, "Reintegro", "Sofi te devolvió 2 gastos compartidos")
  compartido(cenaAnt, 42_000, { fecha: fecha(1, 28), txId: cobroAnt })
  compartido(superAnt, 68_000, { fecha: fecha(1, 28), txId: cobroAnt })
  // Este mes: pendientes.
  compartido(tx(fecha(0, 2), "egreso", 210_000, "Hogar", "Sillón + envío"), 105_000)
  compartido(tx(fecha(0, 5), "egreso", 58_400, "Salidas", "Cena aniversario"), 29_200)
  compartido(tx(fecha(0, 8), "egreso", 90_000, "Supermercado", "Compra de la semana"), 30_000)

  tx(fecha(2, 15), "ingreso", 320_000, "Freelance", "Proyecto diseño web")
  tx(fecha(1, 20), "ingreso", 180_000, "Freelance", "Mantenimiento sitio")
  tx(fecha(2, 10), "egreso", 590_000, "Compra USD", "Compra de USD 500 a TCR 1.180")
  tx(fecha(1, 10), "egreso", 1_200_000, "Compra USD", "Compra de USD 1,000 a TCR 1.200")

  // --- Inversiones -----------------------------------------------------------
  const inversiones: Row[] = []
  const op = (o: {
    broker: string
    activo: string
    tipo: string
    operacion: "compra" | "venta"
    cantidad: number
    precio: number
    moneda: "USD" | "ARS"
    fecha: string
    comision?: number
    tcr?: number
    precioActual?: number
    tcrActual?: number
  }) => {
    if (!yaPaso(o.fecha)) return
    const comision = o.comision ?? 0
    const bruto = o.cantidad * o.precio
    const total = o.operacion === "venta" ? bruto - comision : bruto + comision
    const totalArs = o.moneda === "USD" ? total * (o.tcr ?? 1) : total
    const valorActual = o.precioActual != null ? o.cantidad * o.precioActual * (o.tcrActual ?? 1) : null

    inversiones.push({
      id: id("inv"),
      user_id,
      broker: o.broker,
      activo: o.activo,
      tipo: o.tipo,
      operacion: o.operacion,
      cantidad: o.cantidad,
      precio_compra: o.precio,
      moneda: o.moneda,
      fecha_compra: o.fecha,
      comision,
      exchange_rate: o.moneda === "USD" ? o.tcr : null,
      total_compra: total,
      total_compra_ars: totalArs,
      precio_actual: o.precioActual ?? null,
      tipo_cambio_actual: o.tcrActual ?? null,
      valor_actual_ars: valorActual,
      actualizado_at: o.precioActual != null ? new Date(now.getTime() - 2 * 86_400_000).toISOString() : null,
      created_at: createdAt(o.fecha),
    })
    tx(
      o.fecha,
      o.operacion === "venta" ? "ingreso" : "egreso",
      Math.round(totalArs),
      `${o.operacion === "venta" ? "Venta" : "Inversión"} ${o.tipo}`,
      `${o.broker}: ${o.activo} x ${o.cantidad} a ${o.moneda} ${o.precio}`
    )
  }

  op({ broker: "Cocos", activo: "AAPL", tipo: "CEDEAR", operacion: "compra", cantidad: 20, precio: 11.8, moneda: "USD", fecha: fecha(3, 12), comision: 2, tcr: 1150, precioActual: 13.4, tcrActual: 1210 })
  op({ broker: "Cocos", activo: "AAPL", tipo: "CEDEAR", operacion: "compra", cantidad: 10, precio: 12.6, moneda: "USD", fecha: fecha(1, 12), comision: 1, tcr: 1200, precioActual: 13.4, tcrActual: 1210 })
  op({ broker: "Cocos", activo: "SPY", tipo: "CEDEAR", operacion: "compra", cantidad: 15, precio: 21.5, moneda: "USD", fecha: fecha(2, 12), comision: 2, tcr: 1170, precioActual: 22.1, tcrActual: 1210 })
  op({ broker: "Cocos", activo: "SPY", tipo: "CEDEAR", operacion: "venta", cantidad: 5, precio: 22.4, moneda: "USD", fecha: fecha(0, 2), comision: 1, tcr: 1205 })
  op({ broker: "Binance", activo: "BTC", tipo: "CRYPTO", operacion: "compra", cantidad: 0.004, precio: 92_000, moneda: "USD", fecha: fecha(2, 22), tcr: 1175 })
  op({ broker: "Binance", activo: "ETH", tipo: "CRYPTO", operacion: "compra", cantidad: 0.12, precio: 3_400, moneda: "USD", fecha: fecha(1, 25), tcr: 1205 })
  op({ broker: "Mercado Pago", activo: "AL30", tipo: "BONO", operacion: "compra", cantidad: 300, precio: 860, moneda: "ARS", fecha: fecha(1, 5), precioActual: 905 })

  // --- Servicios -------------------------------------------------------------
  const servicio = (nombre: string, monto: number, frecuencia: string, proximo_pago: string) => ({
    id: id("srv"),
    user_id,
    nombre,
    monto,
    frecuencia,
    proximo_pago,
    created_at: createdAt(fecha(3, 1)),
  })
  const servicios: Row[] = [
    servicio("Luz Edenor", 29_400, "mensual", enDias(-2)),
    servicio("Internet Fibertel", 41_500, "mensual", enDias(3)),
    servicio("Netflix", 11_999, "mensual", enDias(12)),
    servicio("Gimnasio", 32_000, "mensual", enDias(21)),
    servicio("Seguro del auto", 540_000, "anual", enDias(118)),
    servicio("Renovación DNI", 15_000, "unico", enDias(40)),
  ]

  // --- Tarjetas y gastos -----------------------------------------------------
  // Visa: el último resumen cerrado queda impago (para ver "Pagar resumen").
  // Mastercard: al día.
  const visaId = id("card")
  const masterId = id("card")
  const tarjetas: Row[] = [
    {
      id: visaId,
      user_id,
      nombre: "Visa Galicia",
      banco: "Galicia",
      cupo: 2_500_000,
      dia_cierre: 20,
      dia_vencimiento: 5,
      ultimo_ciclo_pagado: currentCardCycleKey(20, now) - 2,
      created_at: createdAt(fecha(6, 1)),
    },
    {
      id: masterId,
      user_id,
      nombre: "Mastercard BBVA",
      banco: "BBVA",
      cupo: 1_200_000,
      dia_cierre: 25,
      dia_vencimiento: 8,
      ultimo_ciclo_pagado: currentCardCycleKey(25, now) - 1,
      created_at: createdAt(fecha(6, 1)),
    },
  ]

  const gasto = (tarjeta_id: string, descripcion: string, monto_total: number, cuotas_total: number, fecha_compra: string) => ({
    id: id("gt"),
    user_id,
    tarjeta_id,
    descripcion,
    monto_total,
    cuotas_total,
    fecha_compra,
    created_at: createdAt(fecha_compra),
  })
  const gastosTarjeta: Row[] = [
    gasto(visaId, "Notebook Lenovo", 1_440_000, 12, fecha(4, 8)),
    gasto(visaId, "Zapatillas", 189_000, 3, fecha(1, 12)),
    gasto(visaId, "Supermercado Jumbo", 74_300, 1, fecha(1, 15)),
    gasto(visaId, "Nafta YPF", 45_000, 1, fecha(0, 2)),
    gasto(visaId, "Spotify", 6_499, 1, fecha(0, 1)),
    gasto(masterId, "Heladera Samsung", 960_000, 6, fecha(2, 20)),
    gasto(masterId, "Pasajes Bariloche", 420_000, 3, fecha(0, 1)),
  ].filter(g => yaPaso(g.fecha_compra))

  return {
    Transacciones: transacciones,
    Servicios: servicios,
    Inversiones: inversiones,
    Tarjetas: tarjetas,
    GastosTarjeta: gastosTarjeta,
    GastosCompartidos: gastosCompartidos,
    savings_balances: [{ user_id, ars_balance: 400_000, usd_balance: 1_500 }],
    Users: [{ id: user_id, email: "demo@cashflow.app" }],
    MercadoPagoTokens: [],
  }
}
