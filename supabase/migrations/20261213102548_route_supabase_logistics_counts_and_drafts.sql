-- Route active logistics/count/draft writes to Supabase rather than legacy Firestore.
alter table public.conteos add column if not exists operation_id text unique;
alter table public.borradores add column if not exists operation_id text unique;
alter table public.borradores add column if not exists movimiento_producto_id text;
alter table public.borradores add column if not exists movimiento_tipo text;
alter table public.borradores add column if not exists movimiento_cantidad numeric;
alter table public.borradores add column if not exists movimiento_nota text;
alter table public.borradores add column if not exists updated_at timestamptz not null default pg_catalog.now();

create or replace function public.rpc_create_transfer(
  p_operation_id text,
  p_caja_ids text[],
  p_observaciones text default '',
  p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.traslados%rowtype;
  v_box public.cajas%rowtype;
  v_codes text[] := '{}';
  v_seq bigint;
  v_code text;
  v_obs text := left(trim(coalesce(p_observaciones, '')), 500);
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id)) < 8 or length(p_operation_id) > 128 then raise exception 'Identificador de operación inválido'; end if;
  if p_caja_ids is null or cardinality(p_caja_ids) < 1 or cardinality(p_caja_ids) > 50 then raise exception 'Seleccioná entre 1 y 50 cajas'; end if;
  if cardinality(p_caja_ids) <> (select count(distinct x)::int from unnest(p_caja_ids) as x) then raise exception 'La selección contiene cajas repetidas'; end if;

  select * into v_existing from public.traslados where id=p_operation_id;
  if found then
    if v_existing.caja_ids = p_caja_ids and v_existing.observaciones = v_obs then
      return jsonb_build_object('id',v_existing.id,'codigo',v_existing.codigo,'idempotent',true);
    end if;
    raise exception 'Identificador de traslado reutilizado con datos diferentes' using errcode='23505';
  end if;

  perform 1 from public.cajas where id=any(p_caja_ids) order by id for update;
  if (select count(*) from public.cajas where id=any(p_caja_ids)) <> cardinality(p_caja_ids) then raise exception 'Una de las cajas seleccionadas no existe'; end if;
  if exists(select 1 from public.cajas where id=any(p_caja_ids) and (estado not in ('preparada','borrador') or traslado_id is not null)) then
    raise exception 'Hay cajas que no están disponibles para traslado';
  end if;

  update public.contadores set traslado_seq=traslado_seq+1 where id='logistica' returning traslado_seq into v_seq;
  if v_seq is null then raise exception 'No se encontró el contador de logística'; end if;
  v_code := 'T-' || lpad(v_seq::text,6,'0');
  select array_agg(codigo order by ord) into v_codes
    from unnest(p_caja_ids) with ordinality wanted(id,ord)
    join public.cajas c on c.id=wanted.id;

  insert into public.traslados(id,codigo,caja_ids,caja_codigos,estado,observaciones)
  values(p_operation_id,v_code,p_caja_ids,v_codes,'en_traslado',v_obs);

  for v_box in select * from public.cajas where id=any(p_caja_ids) order by id loop
    update public.cajas
    set estado='en_traslado',traslado_id=p_operation_id,traslado_codigo=v_code,updated_at=pg_catalog.now(),
        historial_eventos=coalesce(historial_eventos,'[]'::jsonb)||jsonb_build_array(jsonb_build_object(
          'tipo','estado','fecha',pg_catalog.clock_timestamp(),'detalle','Incluida en traslado '||v_code||'.','version',v_box.version,
          'operation_id',p_operation_id,'usuario',auth.jwt()->>'email'))
    where id=v_box.id;
  end loop;
  return jsonb_build_object('id',p_operation_id,'codigo',v_code,'idempotent',false);
end;
$$;

create or replace function public.rpc_create_count_session(
  p_operation_id text,
  p_alcance text,
  p_filtro_valor text,
  p_modo_ciego boolean,
  p_items jsonb,
  p_observaciones text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.conteos%rowtype;
  v_seq bigint;
  v_code text;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id)) < 8 or length(p_operation_id) > 128 then raise exception 'Identificador de operación inválido'; end if;
  if p_alcance not in ('general','sector','categoria','seleccion') then raise exception 'Alcance de conteo inválido'; end if;
  if p_modo_ciego is null or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>551 then raise exception 'La lista de productos del conteo no es válida'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) e where jsonb_typeof(e)<>'object' or coalesce(e->>'productoId','')='' or coalesce(e->>'productoNombre','')='' or coalesce(e->>'productoCodigo','')='') then raise exception 'Hay un producto de conteo inválido'; end if;
  if (select count(distinct e->>'productoId') from jsonb_array_elements(p_items) e) <> jsonb_array_length(p_items) then raise exception 'El conteo contiene productos repetidos'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) e left join public.productos p on p.id=e->>'productoId'
    where p.id is null or p.archivado or p.unificado_en_id is not null
      or p.nombre is distinct from e->>'productoNombre' or p.codigo is distinct from e->>'productoCodigo'
      or p.cantidad is distinct from nullif(e->>'stockTeoricoInicio','')::numeric
      or coalesce(e->'cantidadFisica','null'::jsonb)<>'null'::jsonb
      or coalesce((e->>'conciliado')::boolean,false)) then
    raise exception 'El conteo contiene productos inválidos o datos de stock desactualizados';
  end if;

  select * into v_existing from public.conteos where operation_id=p_operation_id;
  if found then
    if v_existing.alcance=p_alcance and v_existing.filtro_valor=coalesce(p_filtro_valor,'') and v_existing.modo_ciego=p_modo_ciego and v_existing.items=p_items and v_existing.observaciones=left(trim(coalesce(p_observaciones,'')),1000) then
      return jsonb_build_object('id',v_existing.id,'codigo',v_existing.codigo,'idempotent',true);
    end if;
    raise exception 'Identificador de conteo reutilizado con datos diferentes' using errcode='23505';
  end if;

  update public.contadores set conteo_seq=conteo_seq+1 where id='logistica' returning conteo_seq into v_seq;
  if v_seq is null then raise exception 'No se encontró el contador de logística'; end if;
  v_code := 'CF-'||lpad(v_seq::text,6,'0');
  insert into public.conteos(id,operation_id,codigo,alcance,filtro_valor,modo_ciego,estado,items,observaciones,fecha_inicio_ms)
  values(p_operation_id,p_operation_id,v_code,p_alcance,coalesce(p_filtro_valor,''),p_modo_ciego,'en_curso',p_items,left(trim(coalesce(p_observaciones,'')),1000),(extract(epoch from pg_catalog.clock_timestamp())*1000)::bigint);
  return jsonb_build_object('id',p_operation_id,'codigo',v_code,'idempotent',false);
end;
$$;

create or replace function public.rpc_save_count_progress(p_count_id text,p_items jsonb,p_estado text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_count public.conteos%rowtype;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'Los datos del conteo no son válidos'; end if;
  if p_estado not in ('en_curso','finalizado') then raise exception 'Estado de conteo no permitido'; end if;
  select * into v_count from public.conteos where id=p_count_id for update;
  if not found then raise exception 'Sesión de conteo no encontrada' using errcode='P0002'; end if;
  if v_count.estado not in ('en_curso','finalizado') then raise exception 'El conteo ya no admite cambios'; end if;
  if jsonb_array_length(p_items)<>jsonb_array_length(v_count.items) then raise exception 'No se puede cambiar la lista de productos del conteo'; end if;
  if exists(
    select 1 from jsonb_array_elements(p_items) submitted
    where not exists(select 1 from jsonb_array_elements(v_count.items) original
      where original->>'productoId'=submitted->>'productoId'
        and original->>'stockTeoricoInicio'=submitted->>'stockTeoricoInicio'
        and original->>'productoNombre'=submitted->>'productoNombre'
        and original->>'productoCodigo'=submitted->>'productoCodigo')
  ) then raise exception 'No se pueden cambiar los productos ni el stock inicial del conteo'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) e
      where (e->'cantidadFisica'<>'null'::jsonb and (jsonb_typeof(e->'cantidadFisica')<>'number' or (e->>'cantidadFisica')::numeric<0))
         or coalesce((e->>'conciliado')::boolean,false) is distinct from coalesce((select (o->>'conciliado')::boolean from jsonb_array_elements(v_count.items) o where o->>'productoId'=e->>'productoId'),false)
         or coalesce(e->>'movimientoConciliacionId','') is distinct from coalesce((select o->>'movimientoConciliacionId' from jsonb_array_elements(v_count.items) o where o->>'productoId'=e->>'productoId'),'')
         or coalesce(e->>'operacionConciliacionId','') is distinct from coalesce((select o->>'operacionConciliacionId' from jsonb_array_elements(v_count.items) o where o->>'productoId'=e->>'productoId'),'')
  ) then raise exception 'La cantidad debe ser válida; la conciliación solo se registra mediante la operación transaccional'; end if;
  update public.conteos set items=p_items,estado=p_estado,
    fecha_finalizacion=case when p_estado='finalizado' then coalesce(fecha_finalizacion,pg_catalog.now()) else null end,
    updated_at=pg_catalog.now() where id=p_count_id;
  return jsonb_build_object('id',p_count_id,'estado',p_estado);
end;
$$;

create or replace function public.rpc_process_draft_to_stock(
  p_operation_id text,p_draft_id text,p_producto_id text,p_tipo text,p_cantidad numeric,p_nota text default '',p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_draft public.borradores%rowtype;
  v_movement public.movimientos%rowtype;
  v_move_note text;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 or p_producto_id is null or p_tipo not in ('entrada','salida') or p_cantidad is null or p_cantidad<=0 then raise exception 'Datos de movimiento del borrador inválidos'; end if;
  select * into v_draft from public.borradores where id=p_draft_id for update;
  if not found then raise exception 'El borrador no existe' using errcode='P0002'; end if;
  v_move_note:='Borrador: '||v_draft.texto||case when coalesce(p_nota,'')<>'' then ' — '||p_nota else '' end;
  if v_draft.procesado then
    if v_draft.operation_id=p_operation_id and v_draft.movimiento_producto_id=p_producto_id and v_draft.movimiento_tipo=p_tipo and v_draft.movimiento_cantidad=p_cantidad and v_draft.movimiento_nota=coalesce(p_nota,'') then
      return jsonb_build_object('operationId',p_operation_id,'idempotent',true);
    end if;
    raise exception 'El borrador ya fue procesado con otra operación' using errcode='23505';
  end if;
  select * into v_movement from public.movimientos where operation_id=p_operation_id;
  if found and (v_movement.producto_id<>p_producto_id or v_movement.tipo<>p_tipo or v_movement.cantidad<>p_cantidad or v_movement.nota<>v_move_note) then
    raise exception 'Identificador de operación reutilizado con datos diferentes' using errcode='23505';
  end if;
  perform public.rpc_execute_stock_movement(p_operation_id,p_producto_id,p_tipo,p_cantidad,v_move_note,p_usuario);
  update public.borradores set procesado=true,operation_id=p_operation_id,movimiento_producto_id=p_producto_id,movimiento_tipo=p_tipo,movimiento_cantidad=p_cantidad,movimiento_nota=coalesce(p_nota,''),updated_at=pg_catalog.now() where id=p_draft_id;
  return jsonb_build_object('operationId',p_operation_id,'idempotent',false);
end;
$$;

create or replace function public.rpc_update_product_metadata(p_operation_id text,p_producto_id text,p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.productos%rowtype;
  v_history public.historial_ediciones%rowtype;
  v_allowed text[] := array['codigo','nombre','marca','categoria','ubicacion','sector','stock_minimo','proveedor','notas'];
  v_user text := coalesce(auth.jwt()->>'email','');
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 or p_payload is null or jsonb_typeof(p_payload)<>'object' then raise exception 'Datos de edición inválidos'; end if;
  if p_payload='{}'::jsonb then raise exception 'No hay cambios para guardar'; end if;
  if exists(select 1 from jsonb_object_keys(p_payload) k where not (k=any(v_allowed))) then raise exception 'La edición contiene campos no permitidos'; end if;
  if p_payload ? 'nombre' and length(trim(coalesce(p_payload->>'nombre','')))=0 then raise exception 'El nombre del producto no puede quedar vacío'; end if;
  if p_payload ? 'stock_minimo' and ((p_payload->>'stock_minimo')::numeric<0 or (p_payload->>'stock_minimo')::numeric::text in ('NaN','Infinity','-Infinity')) then raise exception 'El stock mínimo debe ser válido y no negativo'; end if;
  if p_payload ? 'codigo' and nullif(trim(p_payload->>'codigo'),'') is not null then perform pg_catalog.pg_advisory_xact_lock(hashtext(lower(trim(p_payload->>'codigo')))); end if;
  if p_payload ? 'codigo' and nullif(trim(p_payload->>'codigo'),'') is not null and exists(select 1 from public.productos where lower(trim(codigo))=lower(trim(p_payload->>'codigo')) and id<>p_producto_id) then
    raise exception 'El código ya está asignado a otro producto' using errcode='23505';
  end if;
  select * into v_product from public.productos where id=p_producto_id for update;
  if not found then raise exception 'El producto no existe' using errcode='P0002'; end if;
  select * into v_history from public.historial_ediciones where id=p_operation_id;
  if found then
    if v_history.producto_id=p_producto_id and v_history.cambios->'payload'=p_payload then return jsonb_build_object('id',p_producto_id,'idempotent',true); end if;
    raise exception 'Identificador de edición reutilizado con datos diferentes' using errcode='23505';
  end if;

  update public.productos set
    codigo=case when p_payload?'codigo' then p_payload->>'codigo' else codigo end,
    nombre=case when p_payload?'nombre' then trim(p_payload->>'nombre') else nombre end,
    marca=case when p_payload?'marca' then p_payload->>'marca' else marca end,
    categoria=case when p_payload?'categoria' then p_payload->>'categoria' else categoria end,
    ubicacion=case when p_payload?'ubicacion' then p_payload->>'ubicacion' else ubicacion end,
    sector=case when p_payload?'sector' then p_payload->>'sector' else sector end,
    stock_minimo=case when p_payload?'stock_minimo' then (p_payload->>'stock_minimo')::numeric else stock_minimo end,
    proveedor=case when p_payload?'proveedor' then p_payload->>'proveedor' else proveedor end,
    notas=case when p_payload?'notas' then p_payload->>'notas' else notas end,
    usuario_edicion=v_user,updated_at=pg_catalog.now()
  where id=p_producto_id;
  insert into public.historial_ediciones(id,producto_id,tipo,cambios,usuario)
  values(p_operation_id,p_producto_id,'edicion',jsonb_build_object('payload',p_payload,'antes',jsonb_build_object('codigo',v_product.codigo,'nombre',v_product.nombre,'marca',v_product.marca,'categoria',v_product.categoria,'ubicacion',v_product.ubicacion,'sector',v_product.sector,'stock_minimo',v_product.stock_minimo,'proveedor',v_product.proveedor,'notas',v_product.notas)),v_user);
  return jsonb_build_object('id',p_producto_id,'idempotent',false);
end;
$$;

create or replace function public.rpc_set_product_archived(p_operation_id text,p_producto_id text,p_archivado boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_product public.productos%rowtype;
  v_history public.historial_ediciones%rowtype;
  v_user text := coalesce(auth.jwt()->>'email','');
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 or p_archivado is null then raise exception 'Datos de archivado inválidos'; end if;
  select * into v_product from public.productos where id=p_producto_id for update;
  if not found then raise exception 'El producto no existe' using errcode='P0002'; end if;
  select * into v_history from public.historial_ediciones where id=p_operation_id;
  if found then
    if v_history.producto_id=p_producto_id and v_history.cambios->>'archivado'=p_archivado::text then return jsonb_build_object('id',p_producto_id,'archivado',p_archivado,'idempotent',true); end if;
    raise exception 'Identificador de operación reutilizado con datos diferentes' using errcode='23505';
  end if;
  if v_product.archivado=p_archivado then return jsonb_build_object('id',p_producto_id,'archivado',p_archivado,'idempotent',true); end if;
  if p_archivado and v_product.cantidad<>0 then raise exception 'Solo se puede archivar un producto con stock 0'; end if;
  if not p_archivado and v_product.unificado_en_id is not null then raise exception 'No se puede restaurar un producto unificado'; end if;
  update public.productos set archivado=p_archivado,fecha_archivado=case when p_archivado then pg_catalog.now() else null end,usuario_edicion=v_user,updated_at=pg_catalog.now() where id=p_producto_id;
  insert into public.historial_ediciones(id,producto_id,tipo,cambios,usuario)
  values(p_operation_id,p_producto_id,case when p_archivado then 'archivado' else 'restauracion' end,
    jsonb_build_object('archivado',p_archivado,'cantidad',v_product.cantidad),v_user);
  return jsonb_build_object('id',p_producto_id,'archivado',p_archivado,'idempotent',false);
end;
$$;

create or replace function public.rpc_update_box(p_operation_id text,p_box_id text,p_expected_version integer,p_items jsonb,p_observaciones text default '',p_motivo text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_box public.cajas%rowtype;
  v_event jsonb;
  v_items jsonb;
  v_version integer;
  v_next_state text;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 or p_expected_version is null or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>5 then raise exception 'Datos de edición de caja inválidos'; end if;
  select * into v_box from public.cajas where id=p_box_id for update;
  if not found then raise exception 'La caja no existe' using errcode='P0002'; end if;
  select e into v_event from jsonb_array_elements(coalesce(v_box.historial_eventos,'[]'::jsonb)) e where e->>'operation_id'=p_operation_id limit 1;
  if v_event is not null then
    if v_event->'request'=jsonb_build_object('expected_version',p_expected_version,'items',p_items,'observaciones',left(trim(coalesce(p_observaciones,'')),1000),'motivo',trim(coalesce(p_motivo,''))) then return jsonb_build_object('id',p_box_id,'version',v_box.version,'idempotent',true); end if;
    raise exception 'Identificador de edición de caja reutilizado' using errcode='23505';
  end if;
  if v_box.version<>p_expected_version then raise exception 'La caja cambió. Actualizá la pantalla antes de editarla.' using errcode='40001'; end if;
  if v_box.estado in ('cancelada','recibida_completa','en_traslado') then raise exception 'La caja no se puede editar en su estado actual'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) e where jsonb_typeof(e)<>'object' or coalesce(e->>'productoId','')='' or jsonb_typeof(e->'cantidadEsperada')<>'number' or (e->>'cantidadEsperada')::numeric<=0 or (e->>'cantidadEsperada')::numeric::text in ('NaN','Infinity','-Infinity') or coalesce((e->>'cantidadRecibida')::numeric,0)<0 or coalesce((e->>'cantidadRecibida')::numeric,0)>(e->>'cantidadEsperada')::numeric) then raise exception 'Los productos o cantidades de la caja no son válidos'; end if;
  if (select count(distinct e->>'productoId') from jsonb_array_elements(p_items) e)<>jsonb_array_length(p_items) then raise exception 'La caja contiene productos repetidos'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) e left join public.productos p on p.id=e->>'productoId' where p.id is null or p.archivado or p.unificado_en_id is not null) then raise exception 'La caja contiene productos inexistentes, archivados o unificados'; end if;
  if exists(select 1 from jsonb_array_elements(coalesce(v_box.items,'[]'::jsonb)) old where coalesce((old->>'cantidadRecibida')::numeric,0)>0 and not exists(select 1 from jsonb_array_elements(p_items) new where new->>'productoId'=old->>'productoId' and (new->>'cantidadRecibida')::numeric=(old->>'cantidadRecibida')::numeric)) then raise exception 'No se pueden eliminar productos ni cambiar cantidades ya recibidas'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) new join jsonb_array_elements(coalesce(v_box.items,'[]'::jsonb)) old on old->>'productoId'=new->>'productoId' where coalesce((new->>'cantidadRecibida')::numeric,0)<>coalesce((old->>'cantidadRecibida')::numeric,0)) then raise exception 'La edición no puede alterar las cantidades recibidas'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) new where not exists(select 1 from jsonb_array_elements(coalesce(v_box.items,'[]'::jsonb)) old where old->>'productoId'=new->>'productoId') and coalesce((new->>'cantidadRecibida')::numeric,0)<>0) then raise exception 'Un producto nuevo no puede incluir unidades recibidas'; end if;
  select coalesce(jsonb_agg(case when e->>'productoId' is not null then e||jsonb_build_object('cantidadRecibida',coalesce((e->>'cantidadRecibida')::numeric,0)) end),'[]'::jsonb) into v_items from jsonb_array_elements(p_items) e;
  v_version:=v_box.version+1;
  v_next_state:=case when v_box.estado='recibida_parcial' and not exists(select 1 from jsonb_array_elements(v_items) e where (e->>'cantidadRecibida')::numeric<(e->>'cantidadEsperada')::numeric) then 'recibida_completa' else v_box.estado end;
  update public.cajas set items=v_items,observaciones=left(trim(coalesce(p_observaciones,'')),1000),version=v_version,estado=v_next_state,updated_at=pg_catalog.now(),
        historial_eventos=coalesce(historial_eventos,'[]'::jsonb)||jsonb_build_array(jsonb_build_object('tipo','edicion','fecha',pg_catalog.clock_timestamp(),'detalle',coalesce(nullif(trim(p_motivo),''),'Contenido actualizado (v'||v_version||').'),'version',v_version,'operation_id',p_operation_id,'request',jsonb_build_object('expected_version',p_expected_version,'items',p_items,'observaciones',left(trim(coalesce(p_observaciones,'')),1000),'motivo',trim(coalesce(p_motivo,''))),'usuario',auth.jwt()->>'email'))
    where id=p_box_id;
  return jsonb_build_object('id',p_box_id,'version',v_version,'estado',v_next_state,'idempotent',false);
end;
$$;

create or replace function public.rpc_transition_box(p_operation_id text,p_box_id text,p_estado text,p_motivo text default '')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_box public.cajas%rowtype; v_event jsonb;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 or p_estado<>'preparada' then raise exception 'Transición de caja inválida'; end if;
  select * into v_box from public.cajas where id=p_box_id for update;
  if not found then raise exception 'La caja no existe' using errcode='P0002'; end if;
  select e into v_event from jsonb_array_elements(coalesce(v_box.historial_eventos,'[]'::jsonb)) e where e->>'operation_id'=p_operation_id limit 1;
  if v_event is not null then
    if v_event->>'tipo'='estado' and v_event->>'detalle'=coalesce(nullif(trim(p_motivo),''),'Estado cambiado a preparada.') then return jsonb_build_object('id',p_box_id,'estado',v_box.estado,'idempotent',true); end if;
    raise exception 'Identificador de transición reutilizado con datos diferentes' using errcode='23505';
  end if;
  if v_box.estado=p_estado then return jsonb_build_object('id',p_box_id,'estado',p_estado,'idempotent',true); end if;
  if v_box.estado<>'borrador' or v_box.traslado_id is not null then raise exception 'La caja no puede pasar a preparada desde su estado actual'; end if;
  update public.cajas set estado=p_estado,updated_at=pg_catalog.now(),historial_eventos=coalesce(historial_eventos,'[]'::jsonb)||jsonb_build_array(jsonb_build_object('tipo','estado','fecha',pg_catalog.clock_timestamp(),'detalle',coalesce(nullif(trim(p_motivo),''),'Estado cambiado a preparada.'),'version',v_box.version,'operation_id',p_operation_id,'usuario',auth.jwt()->>'email')) where id=p_box_id;
  return jsonb_build_object('id',p_box_id,'estado',p_estado,'idempotent',false);
end;
$$;

create or replace function public.rpc_record_box_print(p_box_id text,p_version integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_box public.cajas%rowtype;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_version is null or p_version<1 then raise exception 'Versión de impresión inválida'; end if;
  select * into v_box from public.cajas where id=p_box_id for update;
  if not found then raise exception 'La caja no existe' using errcode='P0002'; end if;
  update public.cajas set ultima_version_impresa=p_version,updated_at=pg_catalog.now(),
    historial_eventos=coalesce(historial_eventos,'[]'::jsonb)||jsonb_build_array(jsonb_build_object('tipo','impresion_solicitada','fecha',pg_catalog.clock_timestamp(),'detalle','Comprobante solicitado para impresión (v'||p_version||').','version',p_version,'usuario',auth.jwt()->>'email')) where id=p_box_id;
  return jsonb_build_object('id',p_box_id,'version',p_version);
end;
$$;

-- Reconciliation records the counted item, enforces lifecycle and keeps stock changes atomic.
create or replace function public.rpc_reconcile_count_item(
  p_operation_id text,p_count_id text,p_producto_id text,p_cantidad_fisica numeric,p_motivo text default '',p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count public.conteos%rowtype;
  v_prod public.productos%rowtype;
  v_item jsonb;
  v_items jsonb;
  v_diff numeric;
  v_user text := coalesce(auth.jwt()->>'email','ferreteriacarnevale@gmail.com');
  v_all_done boolean;
  v_existing public.movimientos%rowtype;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 then raise exception 'Identificador de operación inválido'; end if;
  if p_cantidad_fisica is null or p_cantidad_fisica<0 or p_cantidad_fisica::text in ('NaN','Infinity','-Infinity') then raise exception 'Cantidad física inválida'; end if;
  select * into v_count from public.conteos where id=p_count_id for update;
  if not found then raise exception 'Sesión de conteo no encontrada' using errcode='P0002'; end if;
  select e into v_item from jsonb_array_elements(v_count.items) e where e->>'productoId'=p_producto_id;
  if v_item is null then raise exception 'El producto no pertenece a este conteo'; end if;
  if v_item->>'operacionConciliacionId'=p_operation_id and (v_item->>'cantidadFisica')::numeric=p_cantidad_fisica then return p_operation_id; end if;
  if v_count.estado not in ('finalizado','conciliado') then raise exception 'Finalizá el conteo antes de conciliar'; end if;
  if coalesce((v_item->>'conciliado')::boolean,false) then raise exception 'El producto ya fue conciliado'; end if;
  if exists(select 1 from public.movimientos where operation_id=p_operation_id) then
    select * into v_existing from public.movimientos where operation_id=p_operation_id;
    if v_existing.producto_id=p_producto_id and v_item->>'operacionConciliacionId'=p_operation_id then return p_operation_id; end if;
    raise exception 'Identificador de operación reutilizado con otros datos' using errcode='23505';
  end if;
  select * into v_prod from public.productos where id=p_producto_id for update;
  if not found then raise exception 'Producto no encontrado'; end if;
  if v_prod.archivado or v_prod.unificado_en_id is not null then raise exception 'No se puede conciliar un producto archivado o unificado'; end if;
  v_diff:=p_cantidad_fisica-v_prod.cantidad;
  if v_diff<>0 then
    insert into public.movimientos(id,operation_id,producto_id,producto_nombre,tipo,cantidad,stock_anterior,stock_posterior,nota,usuario)
    values(p_operation_id,p_operation_id,v_prod.id,v_prod.nombre,case when v_diff>0 then 'ajuste_positivo' else 'ajuste_negativo' end,abs(v_diff),v_prod.cantidad,p_cantidad_fisica,
      'Conciliación conteo '||v_count.codigo||case when coalesce(p_motivo,'')<>'' then ' — '||p_motivo else '' end,v_user);
    perform pg_catalog.set_config('afm.allow_stock_update','true',true);
    update public.productos set cantidad=p_cantidad_fisica,ultimo_movimiento_id=p_operation_id,usuario_edicion=v_user,updated_at=pg_catalog.now() where id=v_prod.id;
  end if;
  select coalesce(jsonb_agg(case when e->>'productoId'=p_producto_id then e||jsonb_build_object('cantidadFisica',p_cantidad_fisica,'conciliado',true,'movimientoConciliacionId',case when v_diff=0 then 'sin_diferencia' else p_operation_id end,'operacionConciliacionId',p_operation_id) else e end order by ord),'[]'::jsonb)
    into v_items from jsonb_array_elements(v_count.items) with ordinality as items(e,ord);
  select not exists(select 1 from jsonb_array_elements(v_items) e where e->>'cantidadFisica' is not null and coalesce((e->>'conciliado')::boolean,false)=false and (e->>'cantidadFisica')::numeric<>(e->>'stockTeoricoInicio')::numeric) into v_all_done;
  update public.conteos set items=v_items,estado=case when v_all_done then 'conciliado' else v_count.estado end,updated_at=pg_catalog.now() where id=p_count_id;
  return p_operation_id;
end;
$$;

revoke all on function public.rpc_create_transfer(text,text[],text,text) from public,anon;
grant execute on function public.rpc_create_transfer(text,text[],text,text) to authenticated;
revoke all on function public.rpc_create_count_session(text,text,text,boolean,jsonb,text) from public,anon;
grant execute on function public.rpc_create_count_session(text,text,text,boolean,jsonb,text) to authenticated;
revoke all on function public.rpc_save_count_progress(text,jsonb,text) from public,anon;
grant execute on function public.rpc_save_count_progress(text,jsonb,text) to authenticated;
revoke all on function public.rpc_process_draft_to_stock(text,text,text,text,numeric,text,text) from public,anon;
grant execute on function public.rpc_process_draft_to_stock(text,text,text,text,numeric,text,text) to authenticated;
revoke all on function public.rpc_reconcile_count_item(text,text,text,numeric,text,text) from public,anon;
grant execute on function public.rpc_reconcile_count_item(text,text,text,numeric,text,text) to authenticated;
revoke all on function public.rpc_update_product_metadata(text,text,jsonb) from public,anon;
grant execute on function public.rpc_update_product_metadata(text,text,jsonb) to authenticated;
revoke all on function public.rpc_set_product_archived(text,text,boolean) from public,anon;
grant execute on function public.rpc_set_product_archived(text,text,boolean) to authenticated;
revoke all on function public.rpc_update_box(text,text,integer,jsonb,text,text) from public,anon;
grant execute on function public.rpc_update_box(text,text,integer,jsonb,text,text) to authenticated;
revoke all on function public.rpc_transition_box(text,text,text,text) from public,anon;
grant execute on function public.rpc_transition_box(text,text,text,text) to authenticated;
revoke all on function public.rpc_record_box_print(text,integer) from public,anon;
grant execute on function public.rpc_record_box_print(text,integer) to authenticated;
