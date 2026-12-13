-- =============================================================================
-- AFM STOCK v4.0 — Esquema PostgreSQL, RLS, RPCs Transaccionales, Realtime y Storage
-- Proyecto: Ferretería Carnevale (Cuenta única compartida, Plan Free $0)
-- =============================================================================

create extension if not exists pgcrypto;

-- Función auxiliar de autorización (cuenta única compartida confirmada)
create or replace function public.is_authorized_afm_user()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'ferreteriacarnevale@gmail.com';
$$;

-- 1. Configuración del depósito (3 sectores configurables)
create table if not exists public.deposito_config (
  id text primary key default 'deposito',
  sectores jsonb not null default '[
    {"id":"sector_1","nombre":"Sector 1"},
    {"id":"sector_2","nombre":"Sector 2"},
    {"id":"sector_3","nombre":"Sector 3"}
  ]'::jsonb,
  dias_caja_pendiente_alerta int not null default 3,
  dias_borrador_antiguo_alerta int not null default 5,
  stock_bajo_defecto int not null default 5,
  updated_at timestamptz not null default now()
);

insert into public.deposito_config (id) values ('deposito') on conflict (id) do nothing;

-- 2. Contadores transaccionales (códigos secuenciales irrepetibles)
create table if not exists public.contadores (
  id text primary key default 'logistica',
  caja_seq bigint not null default 0,
  traslado_seq bigint not null default 0,
  retiro_seq bigint not null default 0,
  conteo_seq bigint not null default 0
);

insert into public.contadores (id) values ('logistica') on conflict (id) do nothing;

-- 3. Productos (preserva IDs originales de Firestore para migración 1:1 sin pérdida)
create table if not exists public.productos (
  id text primary key,
  codigo text not null default '',
  nombre text not null check (length(trim(nombre)) > 0),
  marca text not null default '',
  categoria text not null default '',
  ubicacion text not null default '',
  sector text not null default '',
  cantidad numeric not null default 0 check (cantidad >= 0),
  stock_minimo numeric not null default 5 check (stock_minimo >= 0),
  proveedor text not null default '',
  notas text not null default '',
  sku text not null default '',
  codigo_barra text not null default '',
  unidad text not null default '',
  archivado boolean not null default false,
  fecha_archivado timestamptz,
  unificado_en_id text references public.productos(id),
  fecha_unificacion timestamptz,
  aliases text[] not null default '{}',
  codigos_alternativos text[] not null default '{}',
  fotos jsonb not null default '[]'::jsonb,
  ultimo_movimiento_id text,
  usuario_creacion text,
  usuario_edicion text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_productos_nombre on public.productos (lower(nombre));
create index if not exists idx_productos_marca on public.productos (lower(marca));
create index if not exists idx_productos_codigo on public.productos (lower(codigo));
create index if not exists idx_productos_sector on public.productos (sector);

-- 4. Movimientos (inmutables, idempotentes por operation_id)
create table if not exists public.movimientos (
  id text primary key,
  operation_id text unique,
  producto_id text not null,
  producto_nombre text not null,
  tipo text not null check (tipo in ('entrada','salida','creacion','ajuste_positivo','ajuste_negativo','reversion','unificacion')),
  cantidad numeric not null check (cantidad > 0),
  stock_anterior numeric not null check (stock_anterior >= 0),
  stock_posterior numeric not null check (stock_posterior >= 0),
  nota text not null default '',
  motivo text not null default '',
  revertido boolean not null default false,
  revertido_por_id text,
  movimiento_original_id text,
  borrador_id text,
  usuario text not null default 'ferreteriacarnevale@gmail.com',
  created_at timestamptz not null default now()
);

create index if not exists idx_movimientos_fecha on public.movimientos (created_at desc);
create index if not exists idx_movimientos_producto on public.movimientos (producto_id, created_at desc);

-- 5. Historial de ediciones (auditoría inmutable)
create table if not exists public.historial_ediciones (
  id text primary key,
  producto_id text not null,
  tipo text not null check (tipo in ('creacion','edicion','ajuste','archivado','restauracion','unificacion')),
  cambios jsonb not null default '{}'::jsonb,
  usuario text not null default 'ferreteriacarnevale@gmail.com',
  created_at timestamptz not null default now()
);

-- 6. Borradores (notas rápidas)
create table if not exists public.borradores (
  id text primary key,
  texto text not null check (length(trim(texto)) > 0),
  procesado boolean not null default false,
  created_at timestamptz not null default now()
);

-- 7. Cajas logísticas
create table if not exists public.cajas (
  id text primary key,
  codigo text not null unique,
  estado text not null check (estado in ('borrador','preparada','en_traslado','recibida_parcial','recibida_completa','cancelada')),
  version int not null default 1,
  items jsonb not null default '[]'::jsonb,
  observaciones text not null default '',
  traslado_id text,
  traslado_codigo text,
  ultima_version_impresa int,
  ultima_recepcion_movimiento_ids text[] not null default '{}',
  historial_eventos jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. Traslados
create table if not exists public.traslados (
  id text primary key,
  codigo text not null unique,
  caja_ids text[] not null,
  caja_codigos text[] not null,
  estado text not null check (estado in ('en_traslado','parcial','completado','cancelado')),
  observaciones text not null default '',
  created_at timestamptz not null default now()
);

-- 9. Retiros múltiples (inmutables)
create table if not exists public.retiros (
  id text primary key,
  codigo text not null unique,
  operation_id text unique,
  estado text not null default 'confirmado',
  items jsonb not null default '[]'::jsonb,
  movimiento_ids text[] not null default '{}',
  observaciones text not null default '',
  created_at timestamptz not null default now()
);

-- 10. Conteos físicos
create table if not exists public.conteos (
  id text primary key,
  codigo text not null unique,
  alcance text not null check (alcance in ('general','sector','categoria','seleccion')),
  filtro_valor text not null default '',
  modo_ciego boolean not null default true,
  estado text not null check (estado in ('en_curso','finalizado','conciliado','cancelado')),
  items jsonb not null default '[]'::jsonb,
  observaciones text not null default '',
  fecha_inicio_ms bigint not null,
  fecha_finalizacion timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- ROW LEVEL SECURITY (RLS) — Zero Trust por cuenta única compartida
-- =============================================================================
alter table public.deposito_config enable row level security;
alter table public.contadores enable row level security;
alter table public.productos enable row level security;
alter table public.movimientos enable row level security;
alter table public.historial_ediciones enable row level security;
alter table public.borradores enable row level security;
alter table public.cajas enable row level security;
alter table public.traslados enable row level security;
alter table public.retiros enable row level security;
alter table public.conteos enable row level security;

create policy "afm_auth_read_config" on public.deposito_config for select using (public.is_authorized_afm_user());
create policy "afm_auth_write_config" on public.deposito_config for update using (public.is_authorized_afm_user());

create policy "afm_auth_read_productos" on public.productos for select using (public.is_authorized_afm_user());
create policy "afm_auth_insert_productos" on public.productos for insert with check (public.is_authorized_afm_user());
create policy "afm_auth_update_productos" on public.productos for update using (public.is_authorized_afm_user());

create policy "afm_auth_read_movimientos" on public.movimientos for select using (public.is_authorized_afm_user());
create policy "afm_auth_read_historial" on public.historial_ediciones for select using (public.is_authorized_afm_user());
create policy "afm_auth_insert_historial" on public.historial_ediciones for insert with check (public.is_authorized_afm_user());

create policy "afm_auth_all_borradores" on public.borradores for all using (public.is_authorized_afm_user()) with check (public.is_authorized_afm_user());

create policy "afm_auth_read_cajas" on public.cajas for select using (public.is_authorized_afm_user());
create policy "afm_auth_update_cajas" on public.cajas for update using (public.is_authorized_afm_user() and estado not in ('cancelada','recibida_completa'));

create policy "afm_auth_read_traslados" on public.traslados for select using (public.is_authorized_afm_user());
create policy "afm_auth_read_retiros" on public.retiros for select using (public.is_authorized_afm_user());
create policy "afm_auth_read_conteos" on public.conteos for select using (public.is_authorized_afm_user());
create policy "afm_auth_update_conteos" on public.conteos for update using (public.is_authorized_afm_user() and estado not in ('cancelado','conciliado'));

-- =============================================================================
-- RPCs TRANSACCIONALES ACID (Idempotentes con SELECT ... FOR UPDATE)
-- =============================================================================

-- RPC 1: Movimiento atómico de stock (entrada, salida, ajuste_positivo, ajuste_negativo)
create or replace function public.rpc_execute_stock_movement(
  p_operation_id text,
  p_producto_id text,
  p_tipo text,
  p_cantidad numeric,
  p_nota text default '',
  p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
as $$
declare
  v_prod public.productos%rowtype;
  v_new_qty numeric;
begin
  if not public.is_authorized_afm_user() then
    raise exception 'No autorizado';
  end if;
  if p_cantidad is null or p_cantidad <= 0 then
    raise exception 'La cantidad debe ser mayor a 0';
  end if;

  -- Idempotencia
  if exists (select 1 from public.movimientos where operation_id = p_operation_id) then
    return p_operation_id;
  end if;

  select * into v_prod from public.productos where id = p_producto_id for update;
  if not found then raise exception 'Producto no encontrado'; end if;
  if v_prod.archivado or v_prod.unificado_en_id is not null then
    raise exception 'No se puede operar sobre un producto archivado o unificado';
  end if;

  if p_tipo in ('entrada', 'ajuste_positivo', 'creacion') then
    v_new_qty := v_prod.cantidad + p_cantidad;
  elsif p_tipo in ('salida', 'ajuste_negativo') then
    if v_prod.cantidad < p_cantidad then
      raise exception 'Stock insuficiente (disponible: %)', v_prod.cantidad;
    end if;
    v_new_qty := v_prod.cantidad - p_cantidad;
  else
    raise exception 'Tipo de movimiento inválido';
  end if;

  insert into public.movimientos (
    id, operation_id, producto_id, producto_nombre, tipo, cantidad,
    stock_anterior, stock_posterior, nota, usuario
  ) values (
    p_operation_id, p_operation_id, p_producto_id, v_prod.nombre, p_tipo, p_cantidad,
    v_prod.cantidad, v_new_qty, coalesce(p_nota, ''), coalesce(p_usuario, 'ferreteriacarnevale@gmail.com')
  );

  update public.productos
  set cantidad = v_new_qty,
      ultimo_movimiento_id = p_operation_id,
      usuario_edicion = p_usuario,
      updated_at = now()
  where id = p_producto_id;

  return p_operation_id;
end;
$$;

-- RPC 2: Crear caja con código secuencial único C-000001 (NUNCA modifica stock)
create or replace function public.rpc_create_box(
  p_items jsonb,
  p_observaciones text default '',
  p_as_draft boolean default false
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_seq bigint;
  v_code text;
  v_id text;
  v_estado text;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado'; end if;
  if jsonb_array_length(p_items) = 0 then raise exception 'Agregá al menos un producto a la caja'; end if;

  update public.contadores set caja_seq = caja_seq + 1 where id = 'logistica' returning caja_seq into v_seq;
  v_code := 'C-' || lpad(v_seq::text, 6, '0');
  v_id := gen_random_uuid()::text;
  v_estado := case when p_as_draft then 'borrador' else 'preparada' end;

  insert into public.cajas (id, codigo, estado, version, items, observaciones)
  values (v_id, v_code, v_estado, 1, p_items, coalesce(p_observaciones, ''));

  return jsonb_build_object('id', v_id, 'codigo', v_code);
end;
$$;

-- Realtime
alter publication supabase_realtime add table
  public.productos,
  public.movimientos,
  public.cajas,
  public.traslados,
  public.retiros,
  public.borradores,
  public.conteos,
  public.deposito_config;

-- Storage privado para fotografías opcionales (Plan Free 1 GB)
insert into storage.buckets (id, name, public)
values ('product-photos', 'product-photos', false)
on conflict (id) do nothing;
