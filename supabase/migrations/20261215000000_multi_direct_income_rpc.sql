-- =============================================================================
-- AFM STOCK v4.3.0 — Ingreso Directo Múltiple Atómico
-- =============================================================================

alter table public.contadores
  add column if not exists ingreso_seq bigint not null default 0;

create table if not exists public.ingresos_directos (
  id text primary key,
  codigo text not null unique,
  operation_id text unique,
  estado text not null default 'confirmado',
  items jsonb not null default '[]'::jsonb,
  movimiento_ids text[] not null default '{}',
  observaciones text not null default '',
  operation_request jsonb,
  usuario text not null default 'ferreteriacarnevale@gmail.com',
  created_at timestamptz not null default now()
);

create index if not exists idx_ingresos_directos_fecha
  on public.ingresos_directos (created_at desc);

alter table public.ingresos_directos enable row level security;

drop policy if exists "auth_select_ingresos_directos" on public.ingresos_directos;
create policy "auth_select_ingresos_directos"
  on public.ingresos_directos
  for select
  to authenticated
  using (public.is_authorized_afm_user());

create or replace function public.rpc_confirm_multi_direct_income(
  p_operation_id text,
  p_items jsonb,
  p_observaciones text default '',
  p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.ingresos_directos%rowtype;
  v_seq bigint;
  v_code text;
  v_item jsonb;
  v_prod public.productos%rowtype;
  v_qty numeric;
  v_new_qty numeric;
  v_mov_id text;
  v_mov_ids text[] := '{}';
  v_items jsonb := '[]'::jsonb;
  v_idx integer := 0;
  v_total_units numeric := 0;
  v_obs text := left(trim(coalesce(p_observaciones, '')), 1000);
  v_user text := coalesce(auth.jwt()->>'email', '');
  v_canonical_items jsonb;
  v_request jsonb;
begin
  if not public.is_authorized_afm_user() then
    raise exception 'No autorizado' using errcode = '42501';
  end if;

  if p_operation_id is null
     or length(trim(p_operation_id)) < 8
     or p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1
     or jsonb_array_length(p_items) > 50 then
    raise exception 'El ingreso directo debe contener entre 1 y 50 productos';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) e
    where case
      when jsonb_typeof(e) = 'object'
        and coalesce(e->>'productoId', '') <> ''
        and jsonb_typeof(e->'cantidad') = 'number'
      then (e->>'cantidad')::numeric <= 0
        or (e->>'cantidad')::numeric::text in ('NaN', 'Infinity', '-Infinity')
        or mod((e->>'cantidad')::numeric, 1) <> 0
      else true
    end
  ) then
    raise exception 'Cada cantidad de ingreso debe ser un número entero mayor a 0';
  end if;

  if (select count(distinct e->>'productoId') from jsonb_array_elements(p_items) e) <> jsonb_array_length(p_items) then
    raise exception 'No repitas un producto dentro del ingreso directo';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'productoId', e->>'productoId',
        'cantidad', (e->>'cantidad')::numeric
      )
      order by e->>'productoId'
    ),
    '[]'::jsonb
  )
  into v_canonical_items
  from jsonb_array_elements(p_items) e;

  v_request := jsonb_build_object('items', v_canonical_items, 'observaciones', v_obs);

  perform pg_catalog.pg_advisory_xact_lock(hashtext(p_operation_id));

  select * into v_existing
  from public.ingresos_directos
  where operation_id = p_operation_id;

  if found then
    if v_existing.operation_request = v_request then
      return jsonb_build_object(
        'id', v_existing.id,
        'codigo', v_existing.codigo,
        'itemCount', jsonb_array_length(coalesce(v_existing.items, '[]'::jsonb)),
        'totalUnits', (
          select coalesce(sum((x->>'cantidad')::numeric), 0)
          from jsonb_array_elements(coalesce(v_existing.items, '[]'::jsonb)) x
        ),
        'results', coalesce(v_existing.items, '[]'::jsonb),
        'idempotent', true
      );
    end if;
    raise exception 'Identificador de ingreso reutilizado con datos diferentes' using errcode = '23505';
  end if;

  -- Lock determinístico por ID para prevenir deadlocks ante concurrencia
  perform 1
  from public.productos
  where id in (select e->>'productoId' from jsonb_array_elements(p_items) e)
  order by id
  for update;

  if exists (
    select 1
    from jsonb_array_elements(p_items) e
    left join public.productos p on p.id = e->>'productoId'
    where p.id is null or p.archivado or p.unificado_en_id is not null
  ) then
    raise exception 'Hay productos inexistentes, archivados o unificados en el ingreso directo';
  end if;

  update public.contadores
  set ingreso_seq = ingreso_seq + 1
  where id = 'logistica'
  returning ingreso_seq into v_seq;

  if v_seq is null then
    raise exception 'No se encontró el contador de logística';
  end if;

  v_code := 'I-' || lpad(v_seq::text, 6, '0');

  perform pg_catalog.set_config('afm.allow_stock_update', 'true', true);

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty := (v_item->>'cantidad')::numeric;
    select * into v_prod from public.productos where id = v_item->>'productoId';
    v_new_qty := v_prod.cantidad + v_qty;
    v_mov_id := p_operation_id || '_' || v_idx::text;
    v_idx := v_idx + 1;
    v_total_units := v_total_units + v_qty;
    v_mov_ids := array_append(v_mov_ids, v_mov_id);

    insert into public.movimientos (
      id, operation_id, producto_id, producto_nombre, tipo, cantidad,
      stock_anterior, stock_posterior, nota, usuario
    )
    values (
      v_mov_id, v_mov_id, v_prod.id, v_prod.nombre, 'entrada', v_qty,
      v_prod.cantidad, v_new_qty,
      'Ingreso directo ' || v_code || case when v_obs <> '' then ' — ' || v_obs else '' end,
      v_user
    );

    update public.productos
    set cantidad = v_new_qty,
        ultimo_movimiento_id = v_mov_id,
        usuario_edicion = v_user,
        updated_at = pg_catalog.now()
    where id = v_prod.id;

    v_items := v_items || jsonb_build_array(
      jsonb_build_object(
        'productoId', v_prod.id,
        'productoNombre', v_prod.nombre,
        'productoCodigo', v_prod.codigo,
        'productoMarca', v_prod.marca,
        'cantidad', v_qty,
        'stockAnterior', v_prod.cantidad,
        'stockPosterior', v_new_qty,
        'movimientoId', v_mov_id
      )
    );
  end loop;

  insert into public.ingresos_directos (
    id, codigo, operation_id, estado, items, movimiento_ids, observaciones, operation_request, usuario
  )
  values (
    p_operation_id, v_code, p_operation_id, 'confirmado', v_items, v_mov_ids, v_obs, v_request, v_user
  );

  return jsonb_build_object(
    'id', p_operation_id,
    'codigo', v_code,
    'itemCount', v_idx,
    'totalUnits', v_total_units,
    'results', v_items,
    'idempotent', false
  );
end;
$$;

revoke all on function public.rpc_confirm_multi_direct_income(text, jsonb, text, text) from public, anon;
grant execute on function public.rpc_confirm_multi_direct_income(text, jsonb, text, text) to authenticated;
