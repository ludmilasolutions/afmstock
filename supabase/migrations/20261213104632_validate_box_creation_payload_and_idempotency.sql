-- Replace the permissive legacy overload: box creation never records received
-- stock, accepts only active product lines and is safe to retry by operation id.
drop function public.rpc_create_box(jsonb,text,boolean);

create or replace function public.rpc_create_box(
  p_items jsonb,
  p_observaciones text default '',
  p_as_draft boolean default false,
  p_operation_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seq bigint;
  v_code text;
  v_id text;
  v_estado text;
  v_op text:=coalesce(nullif(trim(p_operation_id),''),pg_catalog.gen_random_uuid()::text);
  v_obs text:=left(trim(coalesce(p_observaciones,'')),1000);
  v_request jsonb;
  v_items jsonb;
  v_existing public.cajas%rowtype;
begin
  if not public.is_authorized_afm_user() then raise exception 'No autorizado' using errcode='42501'; end if;
  if p_as_draft is null or p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'La lista de productos de la caja no es válida'; end if;
  if jsonb_array_length(p_items)<1 then raise exception 'Agregá al menos un producto a la caja'; end if;
  if jsonb_array_length(p_items)>50 then raise exception 'Una caja puede contener como máximo 50 productos'; end if;
  if length(v_op)<8 or length(v_op)>128 then raise exception 'Identificador de operación inválido'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) e where case
    when jsonb_typeof(e)='object' and coalesce(e->>'productoId','')<>'' and jsonb_typeof(e->'cantidadEsperada')='number'
      then (e->>'cantidadEsperada')::numeric<=0 or (e->>'cantidadEsperada')::numeric::text in ('NaN','Infinity','-Infinity')
    else true end) then raise exception 'Cada producto debe tener un identificador y una cantidad esperada mayor que 0'; end if;
  if (select count(distinct e->>'productoId') from jsonb_array_elements(p_items) e)<>jsonb_array_length(p_items) then raise exception 'No repitas un producto dentro de la caja'; end if;
  if exists(select 1 from jsonb_array_elements(p_items) e left join public.productos p on p.id=e->>'productoId' where p.id is null or p.archivado or p.unificado_en_id is not null) then raise exception 'La caja contiene productos inexistentes, archivados o unificados'; end if;

  v_request:=jsonb_build_object('items',p_items,'observaciones',v_obs,'as_draft',p_as_draft);
  perform pg_catalog.pg_advisory_xact_lock(hashtext(v_op));
  select b.* into v_existing from public.cajas b
  where exists(select 1 from jsonb_array_elements(coalesce(b.historial_eventos,'[]'::jsonb)) h where h->>'operation_id'=v_op)
  limit 1 for update;
  if found then
    if exists(select 1 from jsonb_array_elements(coalesce(v_existing.historial_eventos,'[]'::jsonb)) h where h->>'operation_id'=v_op and h->'request'=v_request) then
      return jsonb_build_object('id',v_existing.id,'codigo',v_existing.codigo,'idempotent',true);
    end if;
    raise exception 'Identificador de creación de caja reutilizado con datos diferentes' using errcode='23505';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'productoId',p.id,'productoNombre',p.nombre,'productoCodigo',p.codigo,'productoMarca',p.marca,
    'cantidadEsperada',(e->>'cantidadEsperada')::numeric,'cantidadRecibida',0
  ) order by ord),'[]'::jsonb)
  into v_items from jsonb_array_elements(p_items) with ordinality as incoming(e,ord)
  join public.productos p on p.id=e->>'productoId';

  update public.contadores set caja_seq=caja_seq+1 where id='logistica' returning caja_seq into v_seq;
  if v_seq is null then raise exception 'No se encontró el contador de logística'; end if;
  v_code:='C-'||lpad(v_seq::text,6,'0');
  v_id:=pg_catalog.gen_random_uuid()::text;
  v_estado:=case when p_as_draft then 'borrador' else 'preparada' end;
  insert into public.cajas(id,codigo,estado,version,items,observaciones,historial_eventos)
  values(v_id,v_code,v_estado,1,v_items,v_obs,jsonb_build_array(jsonb_build_object(
    'tipo','creacion','fecha',pg_catalog.clock_timestamp(),'detalle','Caja creada.','version',1,
    'operation_id',v_op,'request',v_request,'usuario',auth.jwt()->>'email')));
  return jsonb_build_object('id',v_id,'codigo',v_code,'idempotent',false);
end;
$$;

revoke all on function public.rpc_create_box(jsonb,text,boolean,text) from public,anon;
grant execute on function public.rpc_create_box(jsonb,text,boolean,text) to authenticated;
notify pgrst,'reload schema';
