import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { ArrowLeftRight, CalendarClock, CreditCard, FlaskConical, LayoutDashboard, LogOut, TrendingUp, Users } from "lucide-react"
import { isDemoMode } from "../../supabaseClient"
import type { transactions, investmentPurchase } from "../../types/types"
import SummaryCards from "./components/SummaryCards"
import Charts from "./components/Charts"
import RecentTransactions from "./components/RecentTransactions"
import UpcomingServices from "./components/UpcomingServices"
import TransactionForm, { type SharedPart } from "./components/TransactionForm"
import SharedExpensesSection from "./components/SharedExpensesSection"
import { useAuth } from "../../Context/AuthContext"
import { useToast } from "../../Context/ToastContext"
import EditTransactionModal from "./components/EditTransactionModal"
import ConfirmDeleteModal from "./components/ConfirmDeleteModal"
import ServiceForm from "./components/ServiceForm"
import EditServiceModal from "./components/EditServiceModal"
import CategoryHistoryCard from "./components/CategoryHistoryCard"
import SavingsSection from "./components/SavingSections"
import InvestmentSection from "./components/InvestmentSection"
import PositionDetailModal from "./components/PositionDetailModal"
import EditInvestmentModal from "./components/EditInvestmentModal"
import CreditCardsSection from "./components/CreditCardsSection"
import MercadoPagoConnectionCard from "./components/MercadoPagoConnectionCard"
import Tabs, { type TabItem } from "../../components/ui/Tabs"
import { useTransactions } from "../../Hooks/useTransactions"
import { useServices } from "../../Hooks/useServices"
import { useInvestments } from "../../Hooks/useInvestments"
import { useSavings } from "../../Hooks/useSavings"
import { useCreditCards } from "../../Hooks/useCreditCards"
import { useMercadoPago } from "../../Hooks/useMercadoPago"
import { useDolarRate } from "../../Hooks/useDolarRate"
import { useSharedExpenses } from "../../Hooks/useSharedExpenses"
import { calcPeriodTotals, calcNetWorth, filterCurrentMonth, calcProximaFecha, todayIso, CATEGORIA_REINTEGRO, formatArs } from "../../lib/Finance"
import type { services, creditCard, cardCycleSummary } from "../../types/types"

const TABS: TabItem[] = [
  { id: "resumen", label: "Resumen", icon: LayoutDashboard },
  { id: "movimientos", label: "Movimientos", icon: ArrowLeftRight },
  { id: "inversion", label: "Ahorro e inversión", icon: TrendingUp },
  { id: "tarjetas", label: "Tarjetas", icon: CreditCard },
  { id: "servicios", label: "Servicios", icon: CalendarClock },
  { id: "compartidos", label: "Compartidos", icon: Users },
]

export default function Dashboard() {
  const { user, logout } = useAuth()
  const { showError, showSuccess } = useToast()
  const [activeTab, setActiveTab] = useState("resumen")
  const [searchParams, setSearchParams] = useSearchParams()

  const { transactionsList, addTransaction, editTransaction, removeTransaction, refetch: refetchTransactions } =
    useTransactions(user?.id)
  const { servicesList, addService, editService, removeService } = useServices(user?.id)
  const {
    sharedList,
    loading: sharedLoading,
    addShared,
    markCollected,
    reopen: reopenShared,
    removeShared,
    afterTransactionDeleted,
  } = useSharedExpenses(user?.id)
  const {
    purchases,
    positions,
    loading: investmentsLoading,
    addPurchase,
    updatePositionCurrentValue,
    editPurchase,
    removePurchase,
  } = useInvestments(user?.id)
  const { savings, loading: savingsLoading, updateSavings } = useSavings(user?.id)
  const {
    cards,
    expenses: cardExpenses,
    cycleSummaries,
    loading: cardsLoading,
    addCard,
    editCard,
    removeCard,
    markCyclePaid,
    addExpense: addCardExpense,
    editExpense: editCardExpense,
    removeExpense: removeCardExpense,
  } = useCreditCards(user?.id)
  const {
    status: mpStatus,
    loading: mpLoading,
    connecting: mpConnecting,
    syncing: mpSyncing,
    connect: mpConnect,
    disconnect: mpDisconnect,
    sync: mpSync,
  } = useMercadoPago(user?.id)

  // Después de volver del login de Mercado Pago (ver api/mercadopago/callback.ts),
  // mostramos un aviso según cómo salió y limpiamos el query param.
  useEffect(() => {
    const mp = searchParams.get("mp")
    if (!mp) return

    if (mp === "conectado") {
      showSuccess("Mercado Pago conectado")
    } else if (mp === "error") {
      const reason = searchParams.get("reason") ?? "error desconocido"
      const detail = searchParams.get("detail")
      showError(`No se pudo conectar Mercado Pago (${reason})${detail ? `: ${detail}` : ""}`)
    }

    const next = new URLSearchParams(searchParams)
    next.delete("mp")
    next.delete("reason")
    next.delete("detail")
    setSearchParams(next, { replace: true })
    // Solo queremos que esto corra al montar / cuando cambian los params de la URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const handleMpSync = async () => {
    const result = await mpSync()
    if (result && result.imported > 0) {
      await refetchTransactions()
    }
  }

  // Totales históricos (para saldo líquido y total invertido a costo).
  const historicos = useMemo(() => calcPeriodTotals(transactionsList), [transactionsList])
  // Totales del mes en curso (para las cards de ingresos/egresos/tasa de ahorro).
  const delMes = useMemo(() => calcPeriodTotals(filterCurrentMonth(transactionsList)), [transactionsList])
  // Mismo tramo del mes anterior (del 1 al día de hoy), para comparar en igualdad de condiciones.
  const mesAnteriorAlDia = useMemo(() => {
    const now = new Date()
    const ref = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const delMesAnterior = filterCurrentMonth(transactionsList, ref)
    return calcPeriodTotals(delMesAnterior.filter(t => Number(t.date.slice(8, 10)) <= now.getDate()))
  }, [transactionsList])

  // Cotización para valuar los USD ahorrados: dólar MEP en vivo y, si falla,
  // la última TCR que cargaste en una operación en USD.
  const dolarMep = useDolarRate()
  const ultimaTcrCargada = useMemo(() => {
    const conTcr = purchases
      .filter(p => p.moneda === "USD" && p.exchangeRate != null && p.exchangeRate > 0)
      .sort((a, b) => b.fechaCompra.localeCompare(a.fechaCompra))
    return conTcr[0]?.exchangeRate ?? null
  }, [purchases])
  const cotizacionUsd = dolarMep ?? ultimaTcrCargada

  const netWorth = useMemo(
    () => calcNetWorth(historicos.saldo, savings, cotizacionUsd, positions),
    [historicos.saldo, savings, cotizacionUsd, positions]
  )

  const proximoServicio = useMemo(() => {
    if (servicesList.length === 0) return null
    return [...servicesList].sort((a, b) => a.proximo_pago.localeCompare(b.proximo_pago))[0]
  }, [servicesList])

  const handleAddTransaction = async (transaction: Omit<transactions, "id" | "user_id">, compartido?: SharedPart) => {
    const created = await addTransaction(transaction)
    if (created && compartido) {
      await addShared(created.id, compartido.persona, compartido.monto)
    }
  }

  // Personas con las que ya compartiste, la más reciente primero (para sugerirla en el form).
  const personasCompartidas = useMemo(
    () => [...new Set([...sharedList].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(s => s.persona))],
    [sharedList]
  )

  const handleCollectShared = async (ids: string[], fecha: string, registrarIngreso: boolean) => {
    const items = sharedList.filter(s => ids.includes(s.id))
    if (items.length === 0) return false
    const total = items.reduce((acc, s) => acc + s.monto, 0)
    const personas = [...new Set(items.map(s => s.persona))].join(", ")

    let cobroTxId: string | null = null
    if (registrarIngreso) {
      const tx = await addTransaction({
        amount: total,
        category: CATEGORIA_REINTEGRO,
        description:
          items.length === 1
            ? `${personas} te devolvió: ${transactionsList.find(t => t.id === items[0].transaccionId)?.description || "gasto compartido"}`
            : `${personas} te devolvió ${items.length} gastos compartidos`,
        date: fecha,
        type: "ingreso",
      })
      if (!tx) return false
      cobroTxId = tx.id
    }

    const ok = await markCollected(ids, `${fecha}T12:00:00.000Z`, cobroTxId)
    if (ok) showSuccess(`Cobro de ${formatArs(total)} registrado`)
    return ok
  }

  const handleUndoCollect = async (ids: string[], cobroTransaccionId: string | null) => {
    if (cobroTransaccionId) {
      // Borrar el reintegro ya deja los gastos pendientes (ver afterTransactionDeleted).
      const ok = await removeTransaction(cobroTransaccionId)
      if (ok) await afterTransactionDeleted(cobroTransaccionId)
      return
    }
    await reopenShared(ids)
  }

  const handleRegisterOperation: React.ComponentProps<typeof InvestmentSection>["onRegisterOperation"] = async purchase => {
    const created = await addPurchase(purchase)
    if (!created) return null

    const esVenta = purchase.operacion === "venta"

    const registeredTransaction = await addTransaction({
      amount: purchase.totalCompraArs,
      category: esVenta ? `Venta ${purchase.tipo}` : `Inversión ${purchase.tipo}`,
      description: `${purchase.broker}: ${purchase.activo} x ${purchase.cantidad} a ${purchase.moneda} ${purchase.precioCompra}${
        purchase.exchangeRate ? ` (TCR ${purchase.exchangeRate.toLocaleString("es-AR")})` : ""
      }`,
      date: purchase.fechaCompra,
      type: esVenta ? "ingreso" : "egreso",
    })

    // La operación (compra/venta) ya quedó guardada aunque esto falle: se lo
    // marcamos aparte al usuario para que sepa que tiene que cargar el
    // movimiento de caja a mano en vez de perderlo en silencio.
    if (!registeredTransaction) {
      showError(
        `La ${esVenta ? "venta" : "compra"} se registró, pero no pudimos crear el movimiento en "Movimientos". Cargalo a mano si hace falta.`
      )
    }

    return created
  }

  // Estado del modal de detalle de una posición + edición de una compra puntual.
  const [selectedPositionKey, setSelectedPositionKey] = useState<string | null>(null)
  const selectedPosition = positions.find(p => p.key === selectedPositionKey) ?? null

  const [editingPurchase, setEditingPurchase] = useState<investmentPurchase | null>(null)

  const handleEditPurchaseSave = async (id: string, purchase: Parameters<typeof editPurchase>[1]) => {
    await editPurchase(id, purchase)
    setEditingPurchase(null)
  }

  const handleUsdPurchase = async (arsCost: number, usdAmount: number, rate: number) => {
    const created = await addTransaction({
      amount: arsCost,
      category: "Compra USD",
      description: `Compra de USD ${usdAmount.toLocaleString("en-US")} a TCR ${rate.toLocaleString("es-AR")}`,
      date: todayIso(),
      type: "egreso",
    })
    return Boolean(created)
  }

  // "Pagar resumen": registra el egreso por el resumen YA CERRADO (o los que
  // hayan quedado impagos) y marca ese ciclo como pagado. El ciclo abierto no
  // se puede pagar: todavía puede sumar consumos hasta la fecha de cierre.
  const handlePayCardCycle = async (card: creditCard, summary: cardCycleSummary) => {
    if (summary.resumenAPagar <= 0) return

    const created = await addTransaction({
      amount: summary.resumenAPagar,
      category: `Tarjeta: ${card.nombre}`,
      description: `Pago resumen ${card.nombre} (cierre ${summary.fechaCierreAPagar}, vence ${summary.fechaVencimientoAPagar})`,
      date: todayIso(),
      type: "egreso",
    })

    if (!created) return

    await markCyclePaid(card.id, summary.cicloAPagar)
  }

  const handleAddService: React.ComponentProps<typeof ServiceForm>["onAdd"] = async service => {
    await addService(service)
  }

  // "Descontar": registra la transacción del período actual y mueve el vencimiento
  // al siguiente automáticamente (mensual -> +1 mes, anual -> +1 año).
  // Para servicios "único", ya no corresponde que sigan apareciendo, así que se eliminan.
  const handlePayService = async (service: services) => {
    if (!service.id) return

    const created = await addTransaction({
      amount: service.monto,
      category: `Servicio: ${service.nombre}`,
      description: `Pago de ${service.nombre} (vencimiento ${service.proximo_pago})`,
      date: service.proximo_pago,
      type: "egreso",
    })

    if (!created) return

    if (service.frecuencia === "unico") {
      await removeService(service.id)
      return
    }

    const proximaFecha = calcProximaFecha(service.proximo_pago, service.frecuencia)
    await editService(service.id, { proximo_pago: proximaFecha })
  }

  const [selectedService, setSelectedService] = useState<services | null>(null)
  const [isEditServiceOpen, setIsEditServiceOpen] = useState(false)

  const handleEditServiceClick = (service: services) => {
    setSelectedService(service)
    setIsEditServiceOpen(true)
  }

  const [selectedTransaction, setSelectedTransaction] = useState<transactions | null>(null)
  const [isEditOpen, setIsEditOpen] = useState(false)

  const onEdit = (transaction: transactions) => {
    setSelectedTransaction(transaction)
    setIsEditOpen(true)
  }

  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [transactionToDelete, setTransactionToDelete] = useState<transactions | null>(null)

  const handleDeleteClick = (transaction: transactions) => {
    setTransactionToDelete(transaction)
    setIsDeleteOpen(true)
  }

  const confirmDelete = async () => {
    if (!transactionToDelete) return
    const ok = await removeTransaction(transactionToDelete.id)
    if (ok) await afterTransactionDeleted(transactionToDelete.id)
    setIsDeleteOpen(false)
    setTransactionToDelete(null)
  }

  // Si el movimiento a borrar tiene parte compartida o es un cobro, lo avisamos.
  const mensajeBorrado = useMemo(() => {
    if (!transactionToDelete) return undefined
    const base = "Se borra definitivamente y no se puede deshacer."
    const deuda = sharedList.find(s => s.transaccionId === transactionToDelete.id && !s.cobradoAt)
    if (deuda) return `${base} También se quita lo que te debe ${deuda.persona} (${formatArs(deuda.monto)}).`
    const cobrados = sharedList.filter(s => s.cobroTransaccionId === transactionToDelete.id)
    if (cobrados.length > 0) return `${base} Los gastos que saldaba vuelven a quedar pendientes en Compartidos.`
    return undefined
  }, [transactionToDelete, sharedList])

  const handleLogout = async () => {
    await logout()
  }

  // "maxi.barrionuevo@gmail.com" -> "Maxi"
  const nombreUsuario = useMemo(() => {
    const local = user?.email?.split("@")[0] ?? ""
    const primero = local.split(/[._\-+]/)[0] || local
    return primero ? primero.charAt(0).toUpperCase() + primero.slice(1) : "de nuevo"
  }, [user?.email])
  const fechaHoy = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })

  return (
    <div className="min-h-screen bg-[#F4F6F5]">
      <div className="p-4 md:p-8 space-y-6 md:space-y-7 text-slate-900 max-w-7xl mx-auto">
        {isDemoMode && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900"
          >
            <FlaskConical className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" aria-hidden />
            <p>
              <span className="font-semibold">Modo demo.</span> Estás viendo datos ficticios: lo que cargues se borra al
              recargar la página.
            </p>
          </div>
        )}

        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 md:gap-4 min-w-0">
            <img src="./LogoCashFlow.webp" alt="Cash Flow" className="h-10 md:h-12 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-xl md:text-2xl font-semibold text-slate-900 truncate">Hola, {nombreUsuario}</h1>
              <p className="text-sm text-slate-500 first-letter:uppercase">{fechaHoy}</p>
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-2 shrink-0 rounded-xl border border-slate-200 bg-white px-3 md:px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            <LogOut className="w-4 h-4" aria-hidden />
            <span className="hidden sm:inline">Cerrar sesión</span>
            <span className="sr-only sm:hidden">Cerrar sesión</span>
          </button>
        </header>

        <SummaryCards
          netWorth={netWorth}
          ingresosMes={delMes.ingresos}
          egresosMes={delMes.egresos}
          ingresosMesAnterior={mesAnteriorAlDia.ingresos}
          egresosMesAnterior={mesAnteriorAlDia.egresos}
          tasaAhorro={delMes.tasaAhorro}
          proximoServicio={proximoServicio}
        />

        <Tabs tabs={TABS} active={activeTab} onChange={setActiveTab} />

        {activeTab === "resumen" && (
          <div className="space-y-6">
            <Charts transactions={transactionsList} />
            <CategoryHistoryCard transactions={transactionsList} />
          </div>
        )}

        {activeTab === "movimientos" && (
          <div className="space-y-6">
            <MercadoPagoConnectionCard
              status={mpStatus}
              loading={mpLoading}
              connecting={mpConnecting}
              syncing={mpSyncing}
              onConnect={mpConnect}
              onDisconnect={mpDisconnect}
              onSync={handleMpSync}
            />
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
              <div className="lg:col-span-2">
                <TransactionForm onAdd={handleAddTransaction} personas={personasCompartidas} />
              </div>
              <div className="lg:col-span-3">
                <RecentTransactions
                  transactions={transactionsList}
                  onEdit={onEdit}
                  onDelete={handleDeleteClick}
                  shared={sharedList}
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === "inversion" && (
          <div className="space-y-6">
            <SavingsSection
              savings={savings}
              loading={savingsLoading}
              availableBalance={netWorth.saldoLiquido}
              onUsdPurchase={handleUsdPurchase}
              onUpdateSavings={updateSavings}
            />
            <InvestmentSection
              positions={positions}
              loading={investmentsLoading}
              onRegisterOperation={handleRegisterOperation}
              onOpenPosition={position => setSelectedPositionKey(position.key)}
            />
          </div>
        )}

        {activeTab === "tarjetas" && (
          <CreditCardsSection
            cards={cards}
            expenses={cardExpenses}
            cycleSummaries={cycleSummaries}
            loading={cardsLoading}
            onAddCard={addCard}
            onEditCard={editCard}
            onRemoveCard={removeCard}
            onAddExpense={addCardExpense}
            onEditExpense={editCardExpense}
            onRemoveExpense={removeCardExpense}
            onPayCycle={handlePayCardCycle}
          />
        )}

        {activeTab === "servicios" && (
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
            <div className="lg:col-span-2">
              <ServiceForm userId={user?.id ?? ""} onAdd={handleAddService} />
            </div>
            <div className="lg:col-span-3">
              <UpcomingServices
                services={servicesList}
                onPay={handlePayService}
                onEdit={handleEditServiceClick}
                onDelete={removeService}
              />
            </div>
          </div>
        )}

        {activeTab === "compartidos" && (
          <SharedExpensesSection
            shared={sharedList}
            transactions={transactionsList}
            loading={sharedLoading}
            onCollect={handleCollectShared}
            onUndo={handleUndoCollect}
            onRemove={removeShared}
          />
        )}

        <EditTransactionModal
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          onSave={editTransaction}
          transaction={selectedTransaction}
        />

        <ConfirmDeleteModal
          isOpen={isDeleteOpen}
          onClose={() => setIsDeleteOpen(false)}
          onConfirm={confirmDelete}
          message={mensajeBorrado}
        />

        <EditServiceModal
          isOpen={isEditServiceOpen}
          onClose={() => setIsEditServiceOpen(false)}
          onSave={editService}
          service={selectedService}
        />

        <PositionDetailModal
          position={selectedPosition}
          onClose={() => setSelectedPositionKey(null)}
          onUpdateValue={updatePositionCurrentValue}
          onEditPurchase={purchase => setEditingPurchase(purchase)}
          onRemovePurchase={removePurchase}
        />

        <EditInvestmentModal
          isOpen={editingPurchase !== null}
          onClose={() => setEditingPurchase(null)}
          onSave={handleEditPurchaseSave}
          purchase={editingPurchase}
        />
      </div>
    </div>
  )
}