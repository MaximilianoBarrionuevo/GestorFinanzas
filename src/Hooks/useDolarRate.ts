import { useEffect, useState } from "react"
import { fetchDolarMep } from "../lib/MarketPrices"

/** Cotización del dólar MEP (compra) para valuar en ARS los ahorros en USD. null mientras carga o si falla. */
export function useDolarRate() {
  const [rate, setRate] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchDolarMep().then(value => {
      if (!cancelled) setRate(value)
    })
    return () => {
      cancelled = true
    }
  }, [])

  return rate
}
