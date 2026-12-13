-- =============================================================================
-- AFM STOCK v4.0 — Migración 03: Cuarentena Histórica (0 pérdida), RPCs faltantes y Hardening
-- =============================================================================

-- 1. Tabla de archivo histórico / cuarentena (preserva 100% de registros incompatibles para auditoría)
create table if not exists public.archivo_historico_cuarentena (
  id text primary key,
  coleccion_origen text not null,
  documento_original jsonb not null,
  fecha_original text,
  motivo_incompatibilidad text not null,
  migrado_en timestamptz not null default now()
);

alter table public.archivo_historico_cuarentena enable row level security;

drop policy if exists "afm_auth_read_cuarentena" on public.archivo_historico_cuarentena;
create policy "afm_auth_read_cuarentena"
  on public.archivo_historico_cuarentena
  for select
  to authenticated
  using (public.is_authorized_afm_user());

-- 2. RPC 7: Creación atómica de producto (con movimiento inicial si cantidad > 0)
create or replace function public.rpc_create_product_with_stock(
  p_operation_id text,
  p_id text,
  p_codigo text,
  p_nombre text,
  p_marca text default '',
  p_categoria text default '',
  p_sector text default '',
  p_cantidad numeric default 0,
  p_stock_minimo numeric default 5,
  p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado'; end if;
  if p_cantidad < 0 then raise exception 'La cantidad inicial no puede ser negativa'; end if;

  if exists (select 1 from public.productos where id = p_id) then
    return p_id;
  end if;

  insert into public.productos (
    id, codigo, nombre, marca, categoria, sector, cantidad, stock_minimo,
    ultimo_movimiento_id, usuario_creacion, usuario_edicion
  ) values (
    p_id, coalesce(p_codigo,''), trim(p_nombre), coalesce(p_marca,''), coalesce(p_categoria,''),
    coalesce(p_sector,''), p_cantidad, greatest(0, coalesce(p_stock_minimo, 5)),
    case when p_cantidad > 0 then p_operation_id else null end,
    p_usuario, p_usuario
  );

  if p_cantidad > 0 then
    insert into public.movimientos (
      id, operation_id, producto_id, producto_nombre, tipo, cantidad,
      stock_anterior, stock_posterior, nota, usuario
    ) values (
      p_operation_id, p_operation_id, p_id, trim(p_nombre), 'creacion', p_cantidad,
      0, p_cantidad, 'Alta inicial de producto', p_usuario
    );
  end if;

  return p_id;
end;
$$;

-- 3. RPC 8: Unificación segura y atómica de productos duplicados
create or replace function public.rpc_merge_products(
  p_operation_id text,
  p_primary_id text,
  p_secondary_id text,
  p_final_qty numeric,
  p_motivo text default '',
  p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prim public.productos%rowtype;
  v_sec public.productos%rowtype;
  v_diff numeric;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado'; end if;
  if p_primary_id = p_secondary_id then raise exception 'No se puede unificar un producto consigo mismo'; end if;
  if p_final_qty < 0 then raise exception 'Cantidad final inválida'; end if;

  select * into v_prim from public.productos where id = p_primary_id for update;
  select * into v_sec from public.productos where id = p_secondary_id for update;
  if not found then raise exception 'Producto no encontrado'; end if;
  if v_sec.unificado_en_id is not null then raise exception 'El producto secundario ya fue unificado'; end if;

  v_diff := p_final_qty - v_prim.cantidad;

  if v_diff <> 0 and not exists (select 1 from public.movimientos where operation_id = p_operation_id) then
    insert into public.movimientos (
      id, operation_id, producto_id, producto_nombre, tipo, cantidad,
      stock_anterior, stock_posterior, nota, usuario
    ) values (
      p_operation_id, p_operation_id, v_prim.id, v_prim.nombre, 'unificacion', abs(v_diff),
      v_prim.cantidad, p_final_qty,
      'Unificación con ' || v_sec.nombre || case when coalesce(p_motivo,'') <> '' then ' — ' || p_motivo else '' end,
      p_usuario
    );
  end if;

  update public.productos
  set cantidad = p_final_qty,
      aliases = array(select distinct unnest(coalesce(v_prim.aliases, '{}') || array[v_sec.nombre])),
      codigos_alternativos = case when coalesce(v_sec.codigo,'') <> ''
        then array(select distinct unnest(coalesce(v_prim.codigos_alternativos, '{}') || array[v_sec.codigo]))
        else v_prim.codigos_alternativos end,
      ultimo_movimiento_id = case when v_diff <> 0 then p_operation_id else v_prim.ultimo_movimiento_id end,
      usuario_edicion = p_usuario,
      updated_at = now()
  where id = v_prim.id;

  update public.productos
  set unificado_en_id = v_prim.id,
      archivado = true,
      cantidad = 0,
      fecha_unificacion = now(),
      usuario_edicion = p_usuario,
      updated_at = now()
  where id = v_sec.id;

  return p_operation_id;
end;
$$;

revoke all on function public.rpc_create_product_with_stock(text, text, text, text, text, text, text, numeric, numeric, text) from public;
grant execute on function public.rpc_create_product_with_stock(text, text, text, text, text, text, text, numeric, numeric, text) to authenticated;

revoke all on function public.rpc_merge_products(text, text, text, numeric, text, text) from public;
grant execute on function public.rpc_merge_products(text, text, text, numeric, text, text) to authenticated;
