-- =============================================================================
-- AFM STOCK v4.0 — Migración 02: RPCs Transaccionales Completas, Hardening y Storage RLS
-- =============================================================================

-- Endurecer search_path en funciones existentes
alter function public.is_authorized_afm_user() set search_path = public;
alter function public.rpc_execute_stock_movement(text, text, text, numeric, text, text) set search_path = public;
alter function public.rpc_create_box(jsonb, text, boolean) set search_path = public;

-- RPC 3: Reversión compensatoria atómica (inmutable, previene stock negativo)
create or replace function public.rpc_revert_movement(
  p_operation_id text,
  p_movimiento_id text,
  p_motivo text default '',
  p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_orig public.movimientos%rowtype;
  v_prod public.productos%rowtype;
  v_delta numeric;
  v_new_qty numeric;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado'; end if;
  if exists (select 1 from public.movimientos where operation_id = p_operation_id) then
    return p_operation_id;
  end if;

  select * into v_orig from public.movimientos where id = p_movimiento_id for update;
  if not found then raise exception 'Movimiento original no encontrado'; end if;
  if v_orig.revertido then raise exception 'Este movimiento ya fue revertido'; end if;

  select * into v_prod from public.productos where id = v_orig.producto_id for update;
  if not found then raise exception 'Producto asociado no encontrado'; end if;

  if v_orig.tipo in ('entrada', 'ajuste_positivo', 'creacion') then
    v_delta := -v_orig.cantidad;
  else
    v_delta := v_orig.cantidad;
  end if;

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

  update public.movimientos
  set revertido = true, revertido_por_id = p_operation_id
  where id = v_orig.id;

  update public.productos
  set cantidad = v_new_qty, ultimo_movimiento_id = p_operation_id, usuario_edicion = p_usuario, updated_at = now()
  where id = v_prod.id;

  return p_operation_id;
end;
$$;

-- RPC 4: Recepción física total o parcial de una caja (hasta 50 ítems en 1 sola transacción ACID)
create or replace function public.rpc_receive_box_items(
  p_operation_id text,
  p_box_id text,
  p_expected_version int,
  p_quantities jsonb,
  p_nota text default '',
  p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_box public.cajas%rowtype;
  v_item jsonb;
  v_new_items jsonb := '[]'::jsonb;
  v_prod public.productos%rowtype;
  v_qty numeric;
  v_prev_rec numeric;
  v_esp numeric;
  v_mov_id text;
  v_mov_ids text[] := '{}';
  v_idx int := 0;
  v_all_complete boolean := true;
  v_next_estado text;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado'; end if;
  if exists (select 1 from public.movimientos where operation_id = p_operation_id || '_0') then
    return p_operation_id;
  end if;

  select * into v_box from public.cajas where id = p_box_id for update;
  if not found then raise exception 'La caja no existe'; end if;
  if v_box.estado in ('cancelada', 'recibida_completa') then
    raise exception 'La caja ya está %', v_box.estado;
  end if;
  if v_box.version <> p_expected_version then
    raise exception 'La caja fue modificada por otro dispositivo. Recargá antes de recibir.';
  end if;

  for v_item in select * from jsonb_array_elements(v_box.items)
  loop
    v_esp := coalesce((v_item->>'cantidadEsperada')::numeric, 0);
    v_prev_rec := coalesce((v_item->>'cantidadRecibida')::numeric, 0);
    v_qty := coalesce((p_quantities->>(v_item->>'productoId'))::numeric, 0);

    if v_qty > 0 then
      if v_qty > (v_esp - v_prev_rec) then
        raise exception 'Cantidad recibida supera lo pendiente para %', v_item->>'productoNombre';
      end if;

      select * into v_prod from public.productos where id = v_item->>'productoId' for update;
      if not found then raise exception 'Producto % no encontrado', v_item->>'productoId'; end if;
      if v_prod.archivado or v_prod.unificado_en_id is not null then
        raise exception 'Producto % archivado o unificado', v_prod.nombre;
      end if;

      v_mov_id := p_operation_id || '_' || v_idx::text;
      v_idx := v_idx + 1;
      v_mov_ids := array_append(v_mov_ids, v_mov_id);

      insert into public.movimientos (
        id, operation_id, producto_id, producto_nombre, tipo, cantidad,
        stock_anterior, stock_posterior, nota, usuario
      ) values (
        v_mov_id, v_mov_id, v_prod.id, v_prod.nombre, 'entrada', v_qty,
        v_prod.cantidad, v_prod.cantidad + v_qty,
        'Recepción caja ' || v_box.codigo || case when coalesce(p_nota,'') <> '' then ' — ' || p_nota else '' end,
        p_usuario
      );

      update public.productos
      set cantidad = v_prod.cantidad + v_qty, ultimo_movimiento_id = v_mov_id, usuario_edicion = p_usuario, updated_at = now()
      where id = v_prod.id;

      v_prev_rec := v_prev_rec + v_qty;
    end if;

    if v_prev_rec < v_esp then v_all_complete := false; end if;
    v_new_items := v_new_items || jsonb_build_array(jsonb_set(v_item, '{cantidadRecibida}', to_jsonb(v_prev_rec)));
  end loop;

  if v_idx = 0 then raise exception 'Ingresá al menos una cantidad mayor a 0'; end if;

  v_next_estado := case when v_all_complete then 'recibida_completa' else 'recibida_parcial' end;

  update public.cajas
  set items = v_new_items,
      estado = v_next_estado,
      ultima_recepcion_movimiento_ids = v_mov_ids,
      updated_at = now()
  where id = p_box_id;

  return p_operation_id;
end;
$$;

-- RPC 5: Retiro múltiple atómico (hasta 50 ítems en 1 sola transacción ACID)
create or replace function public.rpc_confirm_multi_withdrawal(
  p_operation_id text,
  p_items jsonb,
  p_observaciones text default '',
  p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.retiros%rowtype;
  v_seq bigint;
  v_code text;
  v_item jsonb;
  v_prod public.productos%rowtype;
  v_qty numeric;
  v_mov_id text;
  v_mov_ids text[] := '{}';
  v_idx int := 0;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado'; end if;
  select * into v_existing from public.retiros where operation_id = p_operation_id;
  if found then return jsonb_build_object('id', v_existing.id, 'codigo', v_existing.codigo); end if;

  if jsonb_array_length(p_items) = 0 then raise exception 'Agregá al menos un producto al retiro'; end if;

  update public.contadores set retiro_seq = retiro_seq + 1 where id = 'logistica' returning retiro_seq into v_seq;
  v_code := 'R-' || lpad(v_seq::text, 6, '0');

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_item->>'cantidad')::numeric, 0);
    if v_qty <= 0 then raise exception 'Cantidad inválida'; end if;

    select * into v_prod from public.productos where id = v_item->>'productoId' for update;
    if not found then raise exception 'Producto % no existe', v_item->>'productoId'; end if;
    if v_prod.archivado or v_prod.unificado_en_id is not null then
      raise exception 'Producto % archivado o unificado', v_prod.nombre;
    end if;
    if v_prod.cantidad < v_qty then
      raise exception 'Stock insuficiente de % (disponible: %)', v_prod.nombre, v_prod.cantidad;
    end if;

    v_mov_id := p_operation_id || '_' || v_idx::text;
    v_idx := v_idx + 1;
    v_mov_ids := array_append(v_mov_ids, v_mov_id);

    insert into public.movimientos (
      id, operation_id, producto_id, producto_nombre, tipo, cantidad,
      stock_anterior, stock_posterior, nota, usuario
    ) values (
      v_mov_id, v_mov_id, v_prod.id, v_prod.nombre, 'salida', v_qty,
      v_prod.cantidad, v_prod.cantidad - v_qty,
      'Retiro ' || v_code || case when coalesce(p_observaciones,'') <> '' then ' — ' || p_observaciones else '' end,
      p_usuario
    );

    update public.productos
    set cantidad = v_prod.cantidad - v_qty, ultimo_movimiento_id = v_mov_id, usuario_edicion = p_usuario, updated_at = now()
    where id = v_prod.id;
  end loop;

  insert into public.retiros (id, codigo, operation_id, estado, items, movimiento_ids, observaciones)
  values (p_operation_id, v_code, p_operation_id, 'confirmado', p_items, v_mov_ids, coalesce(p_observaciones, ''));

  return jsonb_build_object('id', p_operation_id, 'codigo', v_code);
end;
$$;

-- RPC 6: Conciliación atómica de conteo físico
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
set search_path = public
as $$
declare
  v_count public.conteos%rowtype;
  v_prod public.productos%rowtype;
  v_diff numeric;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado'; end if;
  if p_cantidad_fisica < 0 then raise exception 'Cantidad física inválida'; end if;
  if exists (select 1 from public.movimientos where operation_id = p_operation_id) then
    return p_operation_id;
  end if;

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

    update public.productos
    set cantidad = p_cantidad_fisica, ultimo_movimiento_id = p_operation_id, usuario_edicion = p_usuario, updated_at = now()
    where id = v_prod.id;
  end if;

  return p_operation_id;
end;
$$;

-- Revocar permisos públicos y otorgar solo a usuarios autenticados
revoke all on function public.rpc_execute_stock_movement(text, text, text, numeric, text, text) from public;
grant execute on function public.rpc_execute_stock_movement(text, text, text, numeric, text, text) to authenticated;

revoke all on function public.rpc_create_box(jsonb, text, boolean) from public;
grant execute on function public.rpc_create_box(jsonb, text, boolean) to authenticated;

revoke all on function public.rpc_revert_movement(text, text, text, text) from public;
grant execute on function public.rpc_revert_movement(text, text, text, text) to authenticated;

revoke all on function public.rpc_receive_box_items(text, text, int, jsonb, text, text) from public;
grant execute on function public.rpc_receive_box_items(text, text, int, jsonb, text, text) to authenticated;

revoke all on function public.rpc_confirm_multi_withdrawal(text, jsonb, text, text) from public;
grant execute on function public.rpc_confirm_multi_withdrawal(text, jsonb, text, text) to authenticated;

revoke all on function public.rpc_reconcile_count_item(text, text, text, numeric, text, text) from public;
grant execute on function public.rpc_reconcile_count_item(text, text, text, numeric, text, text) to authenticated;

-- Políticas RLS para Storage privado `product-photos`
drop policy if exists "afm_photos_select" on storage.objects;
create policy "afm_photos_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'product-photos' and public.is_authorized_afm_user());

drop policy if exists "afm_photos_insert" on storage.objects;
create policy "afm_photos_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-photos' and public.is_authorized_afm_user());

drop policy if exists "afm_photos_delete" on storage.objects;
create policy "afm_photos_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-photos' and public.is_authorized_afm_user());
