-- Payload-sensitive retries, operation-level serialization and JWT-derived audit identity.
alter table public.retiros add column if not exists operation_request jsonb;
create or replace function public.rpc_execute_stock_movement(
  p_operation_id text,p_producto_id text,p_tipo text,p_cantidad numeric,
  p_nota text default '',p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prod public.productos%rowtype;
  v_existing public.movimientos%rowtype;
  v_new_qty numeric;
  v_note text:=left(coalesce(p_nota,''),1000);
  v_user text:=coalesce(auth.jwt()->>'email','');
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 or p_producto_id is null then raise exception 'Identificadores de operación inválidos'; end if;
  if p_cantidad is null or p_cantidad<=0 or p_cantidad::text in ('NaN','Infinity','-Infinity') then raise exception 'La cantidad debe ser mayor a 0 y finita'; end if;
  if p_tipo not in ('entrada','salida','ajuste_positivo','ajuste_negativo') then raise exception 'Tipo de movimiento inválido'; end if;
  perform pg_catalog.pg_advisory_xact_lock(hashtext(p_operation_id));
  select * into v_existing from public.movimientos where operation_id=p_operation_id;
  if found then
    if v_existing.producto_id=p_producto_id and v_existing.tipo=p_tipo and v_existing.cantidad=p_cantidad and v_existing.nota=v_note then return p_operation_id; end if;
    raise exception 'Identificador de operación reutilizado con datos diferentes' using errcode='23505';
  end if;

  select * into v_prod from public.productos where id=p_producto_id for update;
  if not found then raise exception 'Producto no encontrado' using errcode='P0002'; end if;
  if v_prod.archivado or v_prod.unificado_en_id is not null then raise exception 'No se puede operar sobre un producto archivado o unificado'; end if;
  if p_tipo in ('entrada','ajuste_positivo') then v_new_qty:=v_prod.cantidad+p_cantidad;
  else
    if v_prod.cantidad<p_cantidad then raise exception 'Stock insuficiente (disponible: %)',v_prod.cantidad; end if;
    v_new_qty:=v_prod.cantidad-p_cantidad;
  end if;
  insert into public.movimientos(id,operation_id,producto_id,producto_nombre,tipo,cantidad,stock_anterior,stock_posterior,nota,usuario)
  values(p_operation_id,p_operation_id,p_producto_id,v_prod.nombre,p_tipo,p_cantidad,v_prod.cantidad,v_new_qty,v_note,v_user);
  perform pg_catalog.set_config('afm.allow_stock_update','true',true);
  update public.productos set cantidad=v_new_qty,ultimo_movimiento_id=p_operation_id,usuario_edicion=v_user,updated_at=pg_catalog.now() where id=p_producto_id;
  return p_operation_id;
end;
$$;

create or replace function public.rpc_create_product_with_stock(
  p_operation_id text,p_id text,p_codigo text,p_nombre text,p_marca text default '',p_categoria text default '',p_sector text default '',
  p_cantidad numeric default 0,p_stock_minimo numeric default 5,p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request jsonb;
  v_history public.historial_ediciones%rowtype;
  v_product public.productos%rowtype;
  v_code text:=coalesce(trim(p_codigo),'');
  v_name text:=trim(coalesce(p_nombre,''));
  v_qty numeric:=coalesce(p_cantidad,0);
  v_min numeric:=coalesce(p_stock_minimo,5);
  v_user text:=coalesce(auth.jwt()->>'email','');
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 or p_id is null or v_name='' then raise exception 'Identificadores y nombre de producto inválidos'; end if;
  if v_qty<0 or v_qty::text in ('NaN','Infinity','-Infinity') or v_min<0 or v_min::text in ('NaN','Infinity','-Infinity') then raise exception 'Las cantidades de producto deben ser finitas y no negativas'; end if;
  v_request:=jsonb_build_object('id',p_id,'codigo',v_code,'nombre',v_name,'marca',coalesce(p_marca,''),'categoria',coalesce(p_categoria,''),'sector',coalesce(p_sector,''),'cantidad',v_qty,'stock_minimo',v_min);
  perform pg_catalog.pg_advisory_xact_lock(hashtext(p_operation_id));
  if v_code<>'' then
    perform pg_catalog.pg_advisory_xact_lock(hashtext(lower(v_code)));
    if exists(select 1 from public.productos where lower(trim(codigo))=lower(v_code) and id<>p_id) then raise exception 'El código ya está asignado a otro producto' using errcode='23505'; end if;
  end if;
  select * into v_history from public.historial_ediciones where id=p_operation_id;
  if found then
    if v_history.producto_id=p_id and v_history.tipo='creacion' and v_history.cambios->'request'=v_request then return p_id; end if;
    raise exception 'Identificador de creación reutilizado con datos diferentes' using errcode='23505';
  end if;
  if exists(select 1 from public.productos where id=p_id) then raise exception 'El identificador de producto ya existe' using errcode='23505'; end if;
  if exists(select 1 from public.movimientos where operation_id=p_operation_id) then raise exception 'El identificador de operación ya pertenece a un movimiento' using errcode='23505'; end if;
  insert into public.productos(id,codigo,nombre,marca,categoria,sector,cantidad,stock_minimo,ultimo_movimiento_id,usuario_creacion,usuario_edicion)
  values(p_id,v_code,v_name,coalesce(p_marca,''),coalesce(p_categoria,''),coalesce(p_sector,''),v_qty,v_min,case when v_qty>0 then p_operation_id else null end,v_user,v_user);
  if v_qty>0 then
    insert into public.movimientos(id,operation_id,producto_id,producto_nombre,tipo,cantidad,stock_anterior,stock_posterior,nota,usuario)
    values(p_operation_id,p_operation_id,p_id,v_name,'creacion',v_qty,0,v_qty,'Alta inicial de producto',v_user);
  end if;
  insert into public.historial_ediciones(id,producto_id,tipo,cambios,usuario)
  values(p_operation_id,p_id,'creacion',jsonb_build_object('request',v_request),v_user);
  return p_id;
end;
$$;

create or replace function public.rpc_confirm_multi_withdrawal(
  p_operation_id text,p_items jsonb,p_observaciones text default '',p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.retiros%rowtype;
  v_seq bigint;
  v_code text;
  v_item jsonb;
  v_prod public.productos%rowtype;
  v_qty numeric;
  v_mov_id text;
  v_mov_ids text[]:='{}';
  v_items jsonb:='[]'::jsonb;
  v_idx integer:=0;
  v_obs text:=left(trim(coalesce(p_observaciones,'')),1000);
  v_user text:=coalesce(auth.jwt()->>'email','');
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>50 then raise exception 'El retiro debe contener entre 1 y 50 productos'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) e where case when jsonb_typeof(e)='object' and coalesce(e->>'productoId','')<>'' and jsonb_typeof(e->'cantidad')='number' then (e->>'cantidad')::numeric<=0 or (e->>'cantidad')::numeric::text in ('NaN','Infinity','-Infinity') else true end) then raise exception 'Cada cantidad de retiro debe ser válida y mayor a 0'; end if;
  if (select count(distinct e->>'productoId') from jsonb_array_elements(p_items) e)<>jsonb_array_length(p_items) then raise exception 'No repitas un producto dentro del retiro'; end if;
  perform pg_catalog.pg_advisory_xact_lock(hashtext(p_operation_id));
  select * into v_existing from public.retiros where operation_id=p_operation_id;
  if found then
    if v_existing.operation_request=jsonb_build_object('items',p_items,'observaciones',v_obs) then return jsonb_build_object('id',v_existing.id,'codigo',v_existing.codigo,'idempotent',true); end if;
    raise exception 'Identificador de retiro reutilizado con datos diferentes' using errcode='23505';
  end if;
  perform 1 from public.productos where id in (select e->>'productoId' from jsonb_array_elements(p_items) e) order by id for update;
  if exists(select 1 from jsonb_array_elements(p_items) e left join public.productos p on p.id=e->>'productoId' where p.id is null or p.archivado or p.unificado_en_id is not null or p.cantidad<(e->>'cantidad')::numeric) then raise exception 'Hay productos inexistentes, archivados, unificados o con stock insuficiente'; end if;
  update public.contadores set retiro_seq=retiro_seq+1 where id='logistica' returning retiro_seq into v_seq;
  if v_seq is null then raise exception 'No se encontró el contador de logística'; end if;
  v_code:='R-'||lpad(v_seq::text,6,'0');
  perform pg_catalog.set_config('afm.allow_stock_update','true',true);
  for v_item in select * from jsonb_array_elements(p_items) loop
    v_qty:=(v_item->>'cantidad')::numeric;
    select * into v_prod from public.productos where id=v_item->>'productoId';
    v_mov_id:=p_operation_id||'_'||v_idx::text; v_idx:=v_idx+1; v_mov_ids:=array_append(v_mov_ids,v_mov_id);
    v_items:=v_items||jsonb_build_array(jsonb_build_object('productoId',v_prod.id,'productoNombre',v_prod.nombre,'productoCodigo',v_prod.codigo,'cantidad',v_qty));
    insert into public.movimientos(id,operation_id,producto_id,producto_nombre,tipo,cantidad,stock_anterior,stock_posterior,nota,usuario)
    values(v_mov_id,v_mov_id,v_prod.id,v_prod.nombre,'salida',v_qty,v_prod.cantidad,v_prod.cantidad-v_qty,'Retiro '||v_code||case when v_obs<>'' then ' — '||v_obs else '' end,v_user);
    update public.productos set cantidad=v_prod.cantidad-v_qty,ultimo_movimiento_id=v_mov_id,usuario_edicion=v_user,updated_at=pg_catalog.now() where id=v_prod.id;
  end loop;
  insert into public.retiros(id,codigo,operation_id,estado,items,movimiento_ids,observaciones,operation_request)
  values(p_operation_id,v_code,p_operation_id,'confirmado',v_items,v_mov_ids,v_obs,jsonb_build_object('items',p_items,'observaciones',v_obs));
  return jsonb_build_object('id',p_operation_id,'codigo',v_code,'idempotent',false);
end;
$$;

create or replace function public.rpc_receive_box_items(
  p_operation_id text,p_box_id text,p_expected_version integer,p_quantities jsonb,
  p_nota text default '',p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_box public.cajas%rowtype;
  v_item jsonb;
  v_new_items jsonb:='[]'::jsonb;
  v_prod public.productos%rowtype;
  v_qty numeric;
  v_prev numeric;
  v_expected numeric;
  v_mov_id text;
  v_mov_ids text[]:='{}';
  v_idx integer:=0;
  v_any boolean:=false;
  v_complete boolean:=true;
  v_next_state text;
  v_request jsonb;
  v_event jsonb;
  v_note text:=left(trim(coalesce(p_nota,'')),1000);
  v_user text:=coalesce(auth.jwt()->>'email','');
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 or p_box_id is null or p_expected_version is null or p_quantities is null or jsonb_typeof(p_quantities)<>'object' then raise exception 'Datos de recepción inválidos'; end if;
  if exists(select 1 from jsonb_each(p_quantities) e where case when jsonb_typeof(e.value)='number' then (e.value#>>'{}')::numeric<0 or (e.value#>>'{}')::numeric::text in ('NaN','Infinity','-Infinity') else true end) then raise exception 'Todas las cantidades recibidas deben ser finitas y no negativas'; end if;
  perform pg_catalog.pg_advisory_xact_lock(hashtext(p_operation_id));
  select * into v_box from public.cajas where id=p_box_id for update;
  if not found then raise exception 'La caja no existe' using errcode='P0002'; end if;
  v_request:=jsonb_build_object('box_id',p_box_id,'expected_version',p_expected_version,'quantities',p_quantities,'nota',v_note);
  select e into v_event from jsonb_array_elements(coalesce(v_box.historial_eventos,'[]'::jsonb)) e where e->>'operation_id'=p_operation_id limit 1;
  if v_event is not null then
    if v_event->>'tipo'='recepcion' and v_event->'request'=v_request then return p_operation_id; end if;
    raise exception 'Identificador de recepción reutilizado con datos diferentes' using errcode='23505';
  end if;
  if exists(select 1 from public.movimientos where left(operation_id,length(p_operation_id)+1)=p_operation_id||'_') then raise exception 'El identificador de recepción ya está asociado a movimientos sin evento de auditoría' using errcode='23505'; end if;
  if v_box.estado in ('cancelada','recibida_completa') then raise exception 'La caja ya está %',v_box.estado; end if;
  if v_box.version<>p_expected_version then raise exception 'La caja fue modificada por otro dispositivo. Recargá antes de recibir.' using errcode='40001'; end if;
  if exists(select 1 from jsonb_each(p_quantities) q where not exists(select 1 from jsonb_array_elements(v_box.items) i where i->>'productoId'=q.key)) then raise exception 'La recepción contiene productos que no pertenecen a la caja'; end if;
  perform 1 from public.productos where id in (select key from jsonb_each(p_quantities) where (value#>>'{}')::numeric>0) order by id for update;
  perform pg_catalog.set_config('afm.allow_stock_update','true',true);
  for v_item in select * from jsonb_array_elements(v_box.items) loop
    v_expected:=coalesce((v_item->>'cantidadEsperada')::numeric,0);
    v_prev:=coalesce((v_item->>'cantidadRecibida')::numeric,0);
    v_qty:=coalesce((p_quantities->>(v_item->>'productoId'))::numeric,0);
    if v_qty>0 then
      if v_qty>(v_expected-v_prev) then raise exception 'Cantidad recibida supera lo pendiente para %',v_item->>'productoNombre'; end if;
      select * into v_prod from public.productos where id=v_item->>'productoId';
      if not found then raise exception 'Producto % no encontrado',v_item->>'productoId'; end if;
      if v_prod.archivado or v_prod.unificado_en_id is not null then raise exception 'Producto % archivado o unificado',v_prod.nombre; end if;
      v_mov_id:=p_operation_id||'_'||v_idx::text; v_idx:=v_idx+1; v_mov_ids:=array_append(v_mov_ids,v_mov_id);
      insert into public.movimientos(id,operation_id,producto_id,producto_nombre,tipo,cantidad,stock_anterior,stock_posterior,nota,usuario)
      values(v_mov_id,v_mov_id,v_prod.id,v_prod.nombre,'entrada',v_qty,v_prod.cantidad,v_prod.cantidad+v_qty,'Recepción caja '||v_box.codigo||case when v_note<>'' then ' — '||v_note else '' end,v_user);
      update public.productos set cantidad=v_prod.cantidad+v_qty,ultimo_movimiento_id=v_mov_id,usuario_edicion=v_user,updated_at=pg_catalog.now() where id=v_prod.id;
      v_prev:=v_prev+v_qty; v_any:=true;
    end if;
    if v_prev<v_expected then v_complete:=false; end if;
    v_new_items:=v_new_items||jsonb_build_array(jsonb_set(v_item,'{cantidadRecibida}',to_jsonb(v_prev)));
  end loop;
  if v_idx=0 then raise exception 'Ingresá al menos una cantidad mayor a 0'; end if;
  v_next_state:=case when v_complete then 'recibida_completa' else 'recibida_parcial' end;
  update public.cajas set items=v_new_items,estado=v_next_state,version=v_box.version+1,ultima_recepcion_movimiento_ids=v_mov_ids,updated_at=pg_catalog.now(),
    historial_eventos=coalesce(historial_eventos,'[]'::jsonb)||jsonb_build_array(jsonb_build_object('tipo','recepcion','fecha',pg_catalog.clock_timestamp(),'detalle','Recepción registrada.','version',v_box.version+1,'operation_id',p_operation_id,'box_id',p_box_id,'request',v_request,'movement_ids',v_mov_ids,'usuario',v_user))
    where id=p_box_id;
  return p_operation_id;
end;
$$;

create or replace function public.rpc_revert_movement(
  p_operation_id text,p_movimiento_id text,p_motivo text default '',p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_orig public.movimientos%rowtype;
  v_existing public.movimientos%rowtype;
  v_prod public.productos%rowtype;
  v_box public.cajas%rowtype;
  v_delta numeric;
  v_new_qty numeric;
  v_box_items jsonb:='[]'::jsonb;
  v_item jsonb;
  v_rec numeric;
  v_expected numeric;
  v_any boolean:=false;
  v_complete boolean:=true;
  v_next_state text;
  v_event jsonb;
  v_motivo text:=left(trim(coalesce(p_motivo,'')),1000);
  v_user text:=coalesce(auth.jwt()->>'email','');
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 or p_movimiento_id is null then raise exception 'Identificadores de reversión inválidos'; end if;
  perform pg_catalog.pg_advisory_xact_lock(hashtext(p_operation_id));
  select * into v_existing from public.movimientos where operation_id=p_operation_id;
  if found then
    if v_existing.tipo='reversion' and v_existing.movimiento_original_id=p_movimiento_id and v_existing.motivo=v_motivo then return p_operation_id; end if;
    raise exception 'Identificador de reversión reutilizado con datos diferentes' using errcode='23505';
  end if;
  select * into v_orig from public.movimientos where id=p_movimiento_id for update;
  if not found then raise exception 'Movimiento original no encontrado' using errcode='P0002'; end if;
  if v_orig.revertido then raise exception 'Este movimiento ya fue revertido'; end if;
  select * into v_prod from public.productos where id=v_orig.producto_id for update;
  if not found then raise exception 'Producto asociado no encontrado'; end if;
  v_delta:=case when v_orig.tipo in ('entrada','ajuste_positivo','creacion') then -v_orig.cantidad else v_orig.cantidad end;
  v_new_qty:=v_prod.cantidad+v_delta;
  if v_new_qty<0 then raise exception 'No se puede revertir porque dejaría stock negativo (stock actual: %)',v_prod.cantidad; end if;
  insert into public.movimientos(id,operation_id,producto_id,producto_nombre,tipo,cantidad,stock_anterior,stock_posterior,nota,motivo,movimiento_original_id,usuario)
  values(p_operation_id,p_operation_id,v_prod.id,v_prod.nombre,'reversion',v_orig.cantidad,v_prod.cantidad,v_new_qty,'Reversión de movimiento '||v_orig.id,v_motivo,v_orig.id,v_user);
  update public.movimientos set revertido=true,revertido_por_id=p_operation_id where id=v_orig.id;
  perform pg_catalog.set_config('afm.allow_stock_update','true',true);
  update public.productos set cantidad=v_new_qty,ultimo_movimiento_id=p_operation_id,usuario_edicion=v_user,updated_at=pg_catalog.now() where id=v_prod.id;

  select b.* into v_box from public.cajas b
  where exists(select 1 from jsonb_array_elements(coalesce(b.historial_eventos,'[]'::jsonb)) h where h->>'tipo'='recepcion' and h->'movement_ids' @> jsonb_build_array(v_orig.id))
     or b.ultima_recepcion_movimiento_ids @> array[v_orig.id]
  limit 1 for update;
  if found and v_box.estado<>'cancelada' then
    for v_item in select * from jsonb_array_elements(v_box.items) loop
      v_expected:=coalesce((v_item->>'cantidadEsperada')::numeric,0);
      v_rec:=coalesce((v_item->>'cantidadRecibida')::numeric,0);
      if v_item->>'productoId'=v_orig.producto_id then v_rec:=greatest(0,v_rec-v_orig.cantidad); end if;
      if v_rec>0 then v_any:=true; end if;
      if v_rec<v_expected then v_complete:=false; end if;
      v_box_items:=v_box_items||jsonb_build_array(jsonb_set(v_item,'{cantidadRecibida}',to_jsonb(v_rec)));
    end loop;
    v_next_state:=case when v_complete and v_any then 'recibida_completa' when v_any then 'recibida_parcial' else 'preparada' end;
    v_event:=jsonb_build_object('tipo','reversion','fecha',pg_catalog.clock_timestamp(),'detalle','Reversión de recepción ('||v_orig.cantidad::text||' u. de '||v_prod.nombre||') -> estado '||v_next_state,'version',v_box.version+1,'operation_id',p_operation_id,'original_movement_id',v_orig.id,'usuario',v_user);
    update public.cajas set items=v_box_items,estado=v_next_state,version=v_box.version+1,
      ultima_recepcion_movimiento_ids=array_remove(ultima_recepcion_movimiento_ids,v_orig.id),
      historial_eventos=coalesce(historial_eventos,'[]'::jsonb)||jsonb_build_array(v_event),updated_at=pg_catalog.now() where id=v_box.id;
  end if;
  return p_operation_id;
end;
$$;

revoke all on function public.rpc_receive_box_items(text,text,integer,jsonb,text,text) from public,anon;
grant execute on function public.rpc_receive_box_items(text,text,integer,jsonb,text,text) to authenticated;
revoke all on function public.rpc_revert_movement(text,text,text,text) from public,anon;
grant execute on function public.rpc_revert_movement(text,text,text,text) to authenticated;

revoke all on function public.rpc_execute_stock_movement(text,text,text,numeric,text,text) from public,anon;
grant execute on function public.rpc_execute_stock_movement(text,text,text,numeric,text,text) to authenticated;
revoke all on function public.rpc_create_product_with_stock(text,text,text,text,text,text,text,numeric,numeric,text) from public,anon;
grant execute on function public.rpc_create_product_with_stock(text,text,text,text,text,text,text,numeric,numeric,text) to authenticated;
revoke all on function public.rpc_confirm_multi_withdrawal(text,jsonb,text,text) from public,anon;
grant execute on function public.rpc_confirm_multi_withdrawal(text,jsonb,text,text) to authenticated;
