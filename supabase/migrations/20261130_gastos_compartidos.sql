-- Gastos compartidos: la parte de un egreso que otra persona te tiene que devolver.
--
-- Cómo se registra:
-- * El egreso se carga por el TOTAL que pagaste (así el saldo de caja es real).
-- * Esta tabla guarda quién te debe y cuánto de ese egreso.
-- * Al cobrarlo, la app crea un ingreso con categoría "Reintegro" y lo enlaza en
--   `cobro_transaccion_id`. Las métricas tratan los reintegros como gasto que
--   vuelve (restan de egresos), no como ingreso.
--
-- Ejecutar una vez en Supabase: SQL Editor -> pegar -> Run.
-- (Transacciones.id es bigint, por eso las FKs a esa tabla son bigint.)

create table if not exists public."GastosCompartidos" (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Si se borra el egreso, se borra lo que te debían de ese egreso.
  transaccion_id bigint not null references public."Transacciones" (id) on delete cascade,
  persona text not null check (length(trim(persona)) > 0),
  monto numeric not null check (monto > 0),
  cobrado_at timestamptz,
  -- Ingreso "Reintegro" con el que se cobró. Si se borra ese ingreso, el gasto
  -- vuelve a quedar pendiente (ver trigger más abajo).
  cobro_transaccion_id bigint references public."Transacciones" (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists gastos_compartidos_user_idx on public."GastosCompartidos" (user_id);
create index if not exists gastos_compartidos_tx_idx on public."GastosCompartidos" (transaccion_id);

-- Si el ingreso de cobro se borra (FK -> null), el gasto vuelve a "pendiente".
create or replace function public.gastos_compartidos_reabrir_si_se_borra_cobro()
returns trigger
language plpgsql
as $$
begin
  if old.cobro_transaccion_id is not null and new.cobro_transaccion_id is null then
    new.cobrado_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists gastos_compartidos_reabrir on public."GastosCompartidos";
create trigger gastos_compartidos_reabrir
  before update on public."GastosCompartidos"
  for each row execute function public.gastos_compartidos_reabrir_si_se_borra_cobro();

-- Cada usuario ve y modifica solo lo suyo.
alter table public."GastosCompartidos" enable row level security;

drop policy if exists "gastos_compartidos_propios" on public."GastosCompartidos";
create policy "gastos_compartidos_propios" on public."GastosCompartidos"
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
