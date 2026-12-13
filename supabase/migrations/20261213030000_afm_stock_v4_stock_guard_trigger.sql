-- =============================================================================
-- AFM STOCK v4.0 — Migración 04: Trigger de Integridad de Stock (Prohíbe UPDATE directo de cantidad)
-- Incluso la cuenta autorizada NO puede modificar productos.cantidad sin pasar por una RPC ACID.
-- =============================================================================

create or replace function public.fn_guard_direct_stock_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if NEW.cantidad is distinct from OLD.cantidad then
    if coalesce(current_setting('afm.allow_stock_update', true), '') <> 'true' then
      raise exception 'Modificación directa de productos.cantidad prohibida: utilizá una RPC transaccional auditable.';
    end if;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_guard_direct_stock_update on public.productos;
create trigger trg_guard_direct_stock_update
  before update on public.productos
  for each row
  execute function public.fn_guard_direct_stock_update();

-- Actualizar las RPCs que modifican stock para activar el flag transaccional local (`is_local = true`)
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
set search_path = ''
as $$
declare
  v_prod public.productos%rowtype;
  v_new_qty numeric;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado'; end if;
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'La cantidad debe ser mayor a 0'; end if;
  if exists (select 1 from public.movimientos where operation_id = p_operation_id) then return p_operation_id; end if;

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

  perform set_config('afm.allow_stock_update', 'true', true);
  update public.productos
  set cantidad = v_new_qty, ultimo_movimiento_id = p_operation_id, usuario_edicion = p_usuario, updated_at = now()
  where id = p_producto_id;

  return p_operation_id;
end;
$$;
