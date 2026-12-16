-- Esquema Supabase para Sistema de Reservas - Dirección de Tránsito Municipalidad de Lebu
-- Ejecutar en SQL Editor de Supabase.

create extension if not exists pgcrypto;

create table if not exists public.reservas (
  id text primary key,
  folio text not null unique,
  created_at timestamptz not null default now(),
  rut text not null,
  nombre text not null,
  telefono text not null,
  correo text not null,
  sector text not null,
  tramite text not null,
  clase text not null,
  requiere_prueba boolean not null default false,
  fecha date not null,
  jornada text not null check (jornada in ('manana', 'tarde')),
  hora text not null,
  doctor text not null,
  documentos jsonb not null default '[]'::jsonb,
  estado text not null default 'confirmada' check (estado in ('confirmada', 'cancelada')),

  -- Pago
  monto_clp integer not null default 0,
  metodo_pago text not null default '' check (metodo_pago in ('', 'transferencia', 'webpay', 'caja')),
  banco text not null default '',
  codigo_operacion text not null default '',
  pago_estado text not null default 'pendiente' check (pago_estado in ('pendiente', 'pagado', 'pendiente_caja')),
  pagado_at text not null default '',

  -- Analisis municipal (Paso 2)
  analisis_estado text not null default 'pendiente' check (analisis_estado in ('pendiente', 'aprobado', 'observado')),
  analisis_observacion text not null default '',
  analisis_por text not null default '',
  analisis_at text not null default ''
);

-- Índices útiles
create index if not exists reservas_fecha_jornada_idx on public.reservas (fecha, jornada);
create index if not exists reservas_rut_idx on public.reservas (rut);
create index if not exists reservas_folio_idx on public.reservas (folio);
create index if not exists reservas_created_at_idx on public.reservas (created_at desc);

-- RLS (MVP / demo). Ajustar para producción.
alter table public.reservas enable row level security;

drop policy if exists "reservas_select_public" on public.reservas;
drop policy if exists "reservas_insert_public" on public.reservas;
drop policy if exists "reservas_update_public" on public.reservas;
drop policy if exists "reservas_delete_public" on public.reservas;

create policy "reservas_select_public" on public.reservas for select using (true);
create policy "reservas_insert_public" on public.reservas for insert with check (true);
create policy "reservas_update_public" on public.reservas for update using (true) with check (true);
create policy "reservas_delete_public" on public.reservas for delete using (true);

-- Nota producción: restringir update/delete a rol autenticado de funcionario (auth.role() = 'authenticated')
-- y limitar select/insert según flujo ciudadano.
