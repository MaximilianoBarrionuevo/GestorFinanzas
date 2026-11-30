import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createDemoClient } from './demo/demoClient'

/**
 * Modo demo: datos ficticios en memoria, sin conectarse a Supabase.
 * - Se activa explícitamente con VITE_DEMO_MODE=true, o
 * - automáticamente en desarrollo (npm run dev) si no hay VITE_SUPABASE_URL.
 * En un build de producción sin variables NO cae a la demo: falla, para no
 * mostrarle datos inventados a un usuario real.
 */
export const isDemoMode =
  import.meta.env.VITE_DEMO_MODE === 'true' || (import.meta.env.DEV && !import.meta.env.VITE_SUPABASE_URL)

export const supabase: SupabaseClient = isDemoMode
  ? (createDemoClient() as unknown as SupabaseClient)
  : createClient(import.meta.env.VITE_SUPABASE_URL!, import.meta.env.VITE_SUPABASE_ANON_KEY!)
