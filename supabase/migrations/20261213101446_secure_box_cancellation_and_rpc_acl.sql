-- Close the inherited PUBLIC/anon EXECUTE grants on business SECURITY DEFINER
-- functions and provide a transactional, auditable box cancellation path.

revoke all on function public.rpc_execute_stock_movement(text, text, text, numeric, text, text) from public, anon;
grant execute on function public.rpc_execute_stock_movement(text, text, text, numeric, text, text) to authenticated;
revoke all on function public.rpc_create_box(jsonb, text, boolean) from public, anon;
grant execute on function public.rpc_create_box(jsonb, text, boolean) to authenticated;
revoke all on function public.rpc_revert_movement(text, text, text, text) from public, anon;
grant execute on function public.rpc_revert_movement(text, text, text, text) to authenticated;
revoke all on function public.rpc_receive_box_items(text, text, integer, jsonb, text, text) from public, anon;
grant execute on function public.rpc_receive_box_items(text, text, integer, jsonb, text, text) to authenticated;
revoke all on function public.rpc_confirm_multi_withdrawal(text, jsonb, text, text) from public, anon;
grant execute on function public.rpc_confirm_multi_withdrawal(text, jsonb, text, text) to authenticated;
revoke all on function public.rpc_reconcile_count_item(text, text, text, numeric, text, text) from public, anon;
grant execute on function public.rpc_reconcile_count_item(text, text, text, numeric, text, text) to authenticated;
revoke all on function public.rpc_create_product_with_stock(text, text, text, text, text, text, text, numeric, numeric, text) from public, anon;
grant execute on function public.rpc_create_product_with_stock(text, text, text, text, text, text, text, numeric, numeric, text) to authenticated;
revoke all on function public.rpc_merge_products(text, text, text, numeric, text, text) from public, anon;
grant execute on function public.rpc_merge_products(text, text, text, numeric, text, text) to authenticated;

-- Trigger functions are invoked by PostgreSQL as part of the owning table
-- operation; API roles do not need direct EXECUTE privileges on them.
revoke all on function public.fn_guard_direct_stock_update() from public, anon, authenticated;

create or replace function public.rpc_cancel_box(
  p_operation_id text,
  p_box_id text,
  p_motivo text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_box public.cajas%rowtype;
  v_event jsonb;
  v_previous jsonb;
  v_motivo text := left(trim(coalesce(p_motivo, '')), 500);
  v_received numeric := 0;
begin
  if not public.is_authorized_afm_user() then
    raise exception 'No autorizado para cancelar cajas.' using errcode = '42501';
  end if;
  if p_operation_id is null or length(trim(p_operation_id)) < 8 or length(p_operation_id) > 128 then
    raise exception 'Identificador de operación inválido.' using errcode = '22023';
  end if;
  if p_box_id is null or length(trim(p_box_id)) = 0 then
    raise exception 'Identificador de caja inválido.' using errcode = '22023';
  end if;

  select * into v_box
  from public.cajas
  where id = p_box_id
  for update;
  if not found then
    raise exception 'La caja no existe.' using errcode = 'P0002';
  end if;

  select event into v_previous
  from jsonb_array_elements(coalesce(v_box.historial_eventos, '[]'::jsonb)) as event
  where event->>'operation_id' = p_operation_id
  limit 1;
  if v_previous is not null then
    if v_previous->>'tipo' = 'cancelacion'
       and coalesce(v_previous->>'motivo', '') = v_motivo
       and v_previous->>'box_id' = p_box_id then
      return jsonb_build_object('ok', true, 'idempotent', true, 'boxId', p_box_id, 'codigo', v_box.codigo, 'estado', v_box.estado);
    end if;
    raise exception 'El identificador de operación ya fue usado con otros datos.' using errcode = '23505';
  end if;

  if v_box.estado = 'cancelada' then
    raise exception 'La caja ya se encuentra cancelada.' using errcode = '55000';
  end if;
  if v_box.estado not in ('borrador', 'preparada') or v_box.traslado_id is not null then
    raise exception 'No se puede cancelar una caja vinculada a un traslado o con estado incompatible.' using errcode = '55000';
  end if;

  select coalesce(sum(coalesce(nullif(item->>'cantidadRecibida', '')::numeric, 0)), 0)
    into v_received
  from jsonb_array_elements(coalesce(v_box.items, '[]'::jsonb)) as item;
  if v_received > 0 or cardinality(v_box.ultima_recepcion_movimiento_ids) > 0 then
    raise exception 'La caja tiene unidades recibidas. No se canceló ni se modificó el inventario.' using errcode = '55000';
  end if;

  v_event := jsonb_build_object(
    'tipo', 'cancelacion',
    'fecha', pg_catalog.clock_timestamp(),
    'detalle', coalesce(nullif(v_motivo, ''), 'Caja cancelada.'),
    'motivo', v_motivo,
    'version', v_box.version,
    'operation_id', p_operation_id,
    'box_id', p_box_id,
    'usuario', auth.jwt()->>'email'
  );

  update public.cajas
  set estado = 'cancelada',
      updated_at = pg_catalog.now(),
      historial_eventos = coalesce(historial_eventos, '[]'::jsonb) || jsonb_build_array(v_event)
  where id = p_box_id;

  return jsonb_build_object('ok', true, 'idempotent', false, 'boxId', p_box_id, 'codigo', v_box.codigo, 'estado', 'cancelada');
end;
$$;

revoke all on function public.rpc_cancel_box(text, text, text) from public, anon;
grant execute on function public.rpc_cancel_box(text, text, text) to authenticated;
