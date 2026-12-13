-- =============================================================================
-- AFM STOCK v4.0 — Migración 06: Completar flag afm.allow_stock_update en rpc_reconcile_count_item y rpc_merge_products
-- =============================================================================

create or replace function public.rpc_reconcile_count_item(
  p_operation_id text,
  p_count_id text,
  p_producto_id text,
  p_cantidad_fisica numeric,
  p_motivo text default '',
  p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count public.conteos%rowtype;
  v_prod public.productos%rowtype;
  v_diff numeric;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado'; end if;
  if p_cantidad_fisica < 0 then raise exception 'Cantidad física inválida'; end if;
  if exists (select 1 from public.movimientos where operation_id = p_operation_id) then return p_operation_id; end if;

  select * into v_count from public.conteos where id = p_count_id for update;
  if not found then raise exception 'Sesión de conteo no encontrada'; end if;
  select * into v_prod from public.productos where id = p_producto_id for update;
  if not found then raise exception 'Producto no encontrado'; end if;

  v_diff := p_cantidad_fisica - v_prod.cantidad;
  if v_diff <> 0 then
    insert into public.movimientos (
      id, operation_id, producto_id, producto_nombre, tipo, cantidad,
      stock_anterior, stock_posterior, nota, usuario
    ) values (
      p_operation_id, p_operation_id, v_prod.id, v_prod.nombre,
      case when v_diff > 0 then 'ajuste_positivo' else 'ajuste_negativo' end,
      abs(v_diff), v_prod.cantidad, p_cantidad_fisica,
      'Conciliación conteo ' || v_count.codigo || case when coalesce(p_motivo,'') <> '' then ' — ' || p_motivo else '' end,
      p_usuario
    );

    perform set_config('afm.allow_stock_update', 'true', true);
    update public.productos
    set cantidad = p_cantidad_fisica, ultimo_movimiento_id = p_operation_id, usuario_edicion = p_usuario, updated_at = now()
    where id = v_prod.id;
  end if;

  return p_operation_id;
end;
$$;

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

  perform set_config('afm.allow_stock_update', 'true', true);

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
