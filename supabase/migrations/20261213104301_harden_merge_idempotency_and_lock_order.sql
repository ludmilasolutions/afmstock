-- Replaces the original merge RPC with deterministic locks, complete preconditions,
-- and an audited request record that makes retries payload-sensitive.
create or replace function public.rpc_merge_products(
  p_operation_id text,p_primary_id text,p_secondary_id text,p_final_qty numeric,
  p_motivo text default '',p_usuario text default 'ferreteriacarnevale@gmail.com'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prim public.productos%rowtype;
  v_sec public.productos%rowtype;
  v_history public.historial_ediciones%rowtype;
  v_diff numeric;
  v_motivo text:=left(trim(coalesce(p_motivo,'')),500);
  v_payload jsonb;
  v_user text:=coalesce(auth.jwt()->>'email','');
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_operation_id is null or length(trim(p_operation_id))<8 or p_primary_id is null or p_secondary_id is null or p_primary_id=p_secondary_id then raise exception 'Identificadores de unificación inválidos'; end if;
  if p_final_qty is null or p_final_qty<0 or p_final_qty::text in ('NaN','Infinity','-Infinity') then raise exception 'Cantidad final inválida'; end if;
  v_payload:=jsonb_build_object('primary_id',p_primary_id,'secondary_id',p_secondary_id,'final_qty',p_final_qty,'motivo',v_motivo);
  perform pg_catalog.pg_advisory_xact_lock(hashtext(p_operation_id));
  perform 1 from public.productos where id in (p_primary_id,p_secondary_id) order by id for update;
  select * into v_prim from public.productos where id=p_primary_id;
  if not found then raise exception 'Producto principal no encontrado'; end if;
  select * into v_sec from public.productos where id=p_secondary_id;
  if not found then raise exception 'Producto secundario no encontrado'; end if;
  select * into v_history from public.historial_ediciones where id=p_operation_id;
  if found then
    if v_history.producto_id=p_primary_id and v_history.tipo='unificacion' and v_history.cambios->'request'=v_payload then return p_operation_id; end if;
    raise exception 'Identificador de unificación reutilizado con datos diferentes' using errcode='23505';
  end if;
  if exists(select 1 from public.movimientos where operation_id=p_operation_id) then raise exception 'El identificador ya pertenece a otro movimiento' using errcode='23505'; end if;
  if v_prim.archivado or v_prim.unificado_en_id is not null then raise exception 'El producto principal no está operativo'; end if;
  if v_sec.archivado or v_sec.unificado_en_id is not null then raise exception 'El producto secundario no está operativo'; end if;

  v_diff:=p_final_qty-v_prim.cantidad;
  if v_diff<>0 then
    insert into public.movimientos(id,operation_id,producto_id,producto_nombre,tipo,cantidad,stock_anterior,stock_posterior,nota,usuario)
    values(p_operation_id,p_operation_id,v_prim.id,v_prim.nombre,'unificacion',abs(v_diff),v_prim.cantidad,p_final_qty,
      'Unificación con '||v_sec.nombre||case when v_motivo<>'' then ' — '||v_motivo else '' end,v_user);
  end if;
  perform pg_catalog.set_config('afm.allow_stock_update','true',true);
  update public.productos set cantidad=p_final_qty,
    aliases=array(select distinct unnest(coalesce(v_prim.aliases,'{}')||array[v_sec.nombre])),
    codigos_alternativos=case when coalesce(v_sec.codigo,'')<>'' then array(select distinct unnest(coalesce(v_prim.codigos_alternativos,'{}')||array[v_sec.codigo])) else v_prim.codigos_alternativos end,
    ultimo_movimiento_id=case when v_diff<>0 then p_operation_id else v_prim.ultimo_movimiento_id end,usuario_edicion=v_user,updated_at=pg_catalog.now()
    where id=v_prim.id;
  update public.productos set unificado_en_id=v_prim.id,archivado=true,cantidad=0,fecha_unificacion=pg_catalog.now(),usuario_edicion=v_user,updated_at=pg_catalog.now() where id=v_sec.id;
  insert into public.historial_ediciones(id,producto_id,tipo,cambios,usuario)
  values(p_operation_id,p_primary_id,'unificacion',jsonb_build_object('request',v_payload,'secondary_name',v_sec.nombre,'stock_before',v_prim.cantidad),v_user);
  return p_operation_id;
end;
$$;

revoke all on function public.rpc_merge_products(text,text,text,numeric,text,text) from public,anon;
grant execute on function public.rpc_merge_products(text,text,text,numeric,text,text) to authenticated;
