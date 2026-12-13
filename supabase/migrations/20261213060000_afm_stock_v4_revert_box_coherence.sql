-- =============================================================================
-- AFM STOCK v4.0 — Migración 07 (P1): Coherencia transaccional de cajas al revertir recepciones
-- Actualiza cantidadRecibida, estado ('preparada' / 'recibida_parcial' / 'recibida_completa')
-- y registra evento de reversión en historial_eventos dentro de la misma transacción ACID.
-- NO modifica cajas históricas existentes (como C-000001).
-- =============================================================================

create or replace function public.rpc_revert_movement(
  p_operation_id text,
  p_movimiento_id text,
  p_motivo text default '',
  p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_orig public.movimientos%rowtype;
  v_prod public.productos%rowtype;
  v_delta numeric;
  v_new_qty numeric;
  v_box_code text;
  v_box public.cajas%rowtype;
  v_item jsonb;
  v_new_items jsonb := '[]'::jsonb;
  v_rec numeric;
  v_esp numeric;
  v_any_received boolean := false;
  v_all_complete boolean := true;
  v_next_box_estado text;
  v_new_event jsonb;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado'; end if;
  if exists (select 1 from public.movimientos where operation_id = p_operation_id) then return p_operation_id; end if;

  select * into v_orig from public.movimientos where id = p_movimiento_id for update;
  if not found then raise exception 'Movimiento original no encontrado'; end if;
  if v_orig.revertido then raise exception 'Este movimiento ya fue revertido'; end if;

  select * into v_prod from public.productos where id = v_orig.producto_id for update;
  if not found then raise exception 'Producto asociado no encontrado'; end if;

  v_delta := case when v_orig.tipo in ('entrada', 'ajuste_positivo', 'creacion') then -v_orig.cantidad else v_orig.cantidad end;
  v_new_qty := v_prod.cantidad + v_delta;
  if v_new_qty < 0 then
    raise exception 'No se puede revertir porque dejaría stock negativo (stock actual: %)', v_prod.cantidad;
  end if;

  insert into public.movimientos (
    id, operation_id, producto_id, producto_nombre, tipo, cantidad,
    stock_anterior, stock_posterior, nota, motivo, movimiento_original_id, usuario
  ) values (
    p_operation_id, p_operation_id, v_prod.id, v_prod.nombre, 'reversion', v_orig.cantidad,
    v_prod.cantidad, v_new_qty, 'Reversión de movimiento ' || v_orig.id, coalesce(p_motivo, ''), v_orig.id, p_usuario
  );

  update public.movimientos set revertido = true, revertido_por_id = p_operation_id where id = v_orig.id;

  perform set_config('afm.allow_stock_update', 'true', true);
  update public.productos
  set cantidad = v_new_qty, ultimo_movimiento_id = p_operation_id, usuario_edicion = p_usuario, updated_at = now()
  where id = v_prod.id;

  -- Coherencia logística P1: si el movimiento corresponde a una recepción de caja, recalcular estado e ítems
  v_box_code := substring(coalesce(v_orig.nota, '') from 'Recepción caja (C-[0-9]+)');
  if v_box_code is not null then
    select * into v_box from public.cajas where codigo = v_box_code for update;
    if found and v_box.estado <> 'cancelada' then
      for v_item in select * from jsonb_array_elements(v_box.items)
      loop
        v_esp := coalesce((v_item->>'cantidadEsperada')::numeric, 0);
        v_rec := coalesce((v_item->>'cantidadRecibida')::numeric, 0);
        if (v_item->>'productoId') = v_orig.producto_id then
          v_rec := greatest(0, v_rec - v_orig.cantidad);
        end if;
        if v_rec > 0 then v_any_received := true; end if;
        if v_rec < v_esp then v_all_complete := false; end if;
        v_new_items := v_new_items || jsonb_build_array(jsonb_set(v_item, '{cantidadRecibida}', to_jsonb(v_rec)));
      end loop;

      v_next_box_estado := case
        when v_all_complete and v_any_received then 'recibida_completa'
        when v_any_received then 'recibida_parcial'
        else 'preparada'
      end;

      v_new_event := jsonb_build_object(
        'tipo', 'reversion',
        'fecha', now()::text,
        'detalle', 'Reversión de recepción (' || v_orig.cantidad::text || ' u. de ' || v_prod.nombre || ') -> estado ' || v_next_box_estado,
        'version', v_box.version
      );

      update public.cajas
      set items = v_new_items,
          estado = v_next_box_estado,
          historial_eventos = coalesce(v_box.historial_eventos, '[]'::jsonb) || jsonb_build_array(v_new_event),
          updated_at = now()
      where id = v_box.id;
    end if;
  end if;

  return p_operation_id;
end;
$$;
