-- Only the logistics RPCs may write the IDs and history used for reversal.
revoke update on public.cajas from public, anon, authenticated;

-- Preview only. Repeat all checks while holding the row lock at commit time.
create function public.rpc_receipt_context(p_movimiento_id text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  m public.movimientos%rowtype;
  b public.cajas%rowtype;
  reason text;
  remaining numeric;
begin
  if public.is_authorized_afm_user() is not true then
    raise exception 'No autorizado' using errcode='42501';
  end if;
  select * into strict m from public.movimientos where id=p_movimiento_id;
  if m.tipo <> 'entrada' then return null; end if;
  begin
    select c.* into strict b from public.cajas c
    where m.id=any(c.ultima_recepcion_movimiento_ids)
       or c.historial_eventos @> jsonb_build_array(jsonb_build_object(
          'tipo','recepcion','movement_ids',jsonb_build_array(m.id)));
  exception
    when too_many_rows then raise exception 'El movimiento figura en varias cajas. Revisá el historial.';
    when no_data_found then
      -- A note is not proof of ownership. Never mutate a box on text alone.
      if m.nota ~ '^Recepción caja C-[0-9]+' and m.id ~ '^rec_' then
        raise exception 'Falta el vínculo de esta recepción histórica. Revisá la caja antes de revertir.';
      end if;
      return null;
  end;
  if b.estado not in ('recibida_completa','recibida_parcial')
     or (select count(*) from jsonb_array_elements(b.items) i
         where i->>'productoId'=m.producto_id and (i->>'cantidadRecibida')::numeric>=m.cantidad)<>1
     or (select count(distinct i->>'productoId') from jsonb_array_elements(b.items) i)<>jsonb_array_length(b.items)
     or exists(select 1 from jsonb_array_elements(b.items) i
        where coalesce((i->>'cantidadRecibida')::numeric,0)<0) then
    raise exception 'La caja no coincide con las unidades de la recepción. Revisá el historial.';
  end if;
  select sum(coalesce((i->>'cantidadRecibida')::numeric,0))-m.cantidad
    into remaining from jsonb_array_elements(b.items) i;
  if remaining>0 or exists(
    select 1 from (
      select unnest(b.ultima_recepcion_movimiento_ids) as id
      union
      select jsonb_array_elements_text(h->'movement_ids')
        from jsonb_array_elements(b.historial_eventos) h where h->>'tipo'='recepcion'
    ) refs left join public.movimientos other on other.id=refs.id
    where refs.id<>m.id and other.revertido is not true
  ) then
    reason:='La caja conserva otras recepciones activas. Podés revertir esta entrada y dejarla pendiente.';
  elsif b.traslado_id is not null or nullif(b.traslado_codigo,'') is not null or
    exists(select 1 from public.traslados t where b.id=any(t.caja_ids) and t.estado<>'cancelado') then
    reason:='No se puede cancelar la caja porque está vinculada a un traslado.';
  end if;
  return jsonb_build_object('boxId',b.id,'codigo',b.codigo,'blockedReason',reason);
exception when no_data_found then raise exception 'Movimiento no encontrado' using errcode='P0002';
end;
$$;

-- The previous implementation remains internal. Only validated entry points
-- can use it. Lock order for all clients: operation, original, box, product.
alter function public.rpc_revert_movement(text,text,text,text) rename to afm_apply_reversal;
revoke all on function public.afm_apply_reversal(text,text,text,text) from public,anon,authenticated;

create function public.afm_checked_reversal(
  p_operation_id text,p_movimiento_id text,p_motivo text,p_action text
) returns text language plpgsql security invoker set search_path = ''
as $$
declare
  m public.movimientos%rowtype;
  prior public.movimientos%rowtype;
  b public.cajas%rowtype;
  ctx jsonb;
  actor text:=auth.jwt()->>'email';
  action text:=coalesce(p_action,'leave_pending');
  prior_action text;
  event jsonb;
begin
  if public.is_authorized_afm_user() is not true then
    raise exception 'No autorizado' using errcode='42501';
  end if;
  if coalesce(length(trim(p_operation_id)),0) not between 8 and 128
     or nullif(trim(p_movimiento_id),'') is null then
    raise exception 'Identificador de reversión inválido';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_operation_id));
  select * into prior from public.movimientos where operation_id=p_operation_id;
  if found then
    select h->>'box_action' into prior_action
    from public.cajas c cross join lateral jsonb_array_elements(c.historial_eventos) h
    where h->>'tipo'='reversion' and h->>'operation_id'=p_operation_id
      and h->>'original_movement_id'=p_movimiento_id and h ? 'box_action';
    if prior.tipo='reversion' and prior.movimiento_original_id=p_movimiento_id
       and prior.motivo=left(trim(coalesce(p_motivo,'')),1000)
       and (prior_action=action or (prior_action is null and p_action is null)) then
      return p_operation_id;
    end if;
    raise exception 'Identificador de reversión reutilizado con datos diferentes' using errcode='23505';
  end if;
  select * into m from public.movimientos where id=p_movimiento_id for update;
  if not found then raise exception 'Movimiento no encontrado' using errcode='P0002'; end if;
  if m.revertido then raise exception 'Este movimiento ya fue revertido'; end if;
  if m.tipo in ('reversion','unificacion') then raise exception 'Este movimiento no admite reversión'; end if;
  ctx:=public.rpc_receipt_context(m.id);
  if ctx is null then
    if p_action is not null then raise exception 'El movimiento no corresponde a una recepción de caja'; end if;
    return public.afm_apply_reversal(p_operation_id,m.id,p_motivo,actor);
  end if;

  select * into strict b from public.cajas where id=ctx->>'boxId' for update;
  perform 1 from public.traslados t where t.id=b.traslado_id or b.id=any(t.caja_ids)
    order by t.id for update;
  ctx:=public.rpc_receipt_context(m.id);
  if ctx->>'boxId' is distinct from b.id then raise exception 'Cambió la caja. Actualizá la pantalla.'; end if;
  if action='cancel' and ctx->>'blockedReason' is not null then
    raise exception '%' ,ctx->>'blockedReason' using errcode='55000';
  end if;

  perform public.afm_apply_reversal(p_operation_id,m.id,p_motivo,actor);
  select * into strict b from public.cajas where id=ctx->>'boxId';
  event:=b.historial_eventos->-1;
  if event->>'operation_id' is distinct from p_operation_id
     or event->>'original_movement_id' is distinct from m.id then
    raise exception 'No se pudo registrar la reversión de la caja.';
  end if;
  -- Keep the decision with the reversal even when the legacy latest-ID
  -- array no longer contains the original movement.
  update public.cajas set historial_eventos=jsonb_set(historial_eventos,'{-1}',
    event||jsonb_build_object('box_action',action,'box_id',b.id)) where id=b.id;
  if action='cancel' then
    if b.estado<>'preparada' or exists(select 1 from jsonb_array_elements(b.items) i
      where coalesce((i->>'cantidadRecibida')::numeric,0)<>0) then
      raise exception 'La caja conserva otras recepciones activas.';
    end if;
    perform public.rpc_cancel_box('cancel_rev_'||md5(p_operation_id),b.id,
      'Caja cancelada al revertir la recepción '||m.id);
    if not exists(select 1 from public.cajas where id=b.id and estado='cancelada') then
      raise exception 'No se pudo cancelar la caja.';
    end if;
  end if;
  return p_operation_id;
end;
$$;
revoke all on function public.afm_checked_reversal(text,text,text,text) from public,anon,authenticated;

-- Preserve the existing signature for non-receipts and cached clients.
create function public.rpc_revert_movement(
  p_operation_id text,p_movimiento_id text,p_motivo text default '',p_usuario text default null
) returns text language sql security definer set search_path = ''
as $$ select public.afm_checked_reversal(p_operation_id,p_movimiento_id,p_motivo,null) $$;

create function public.rpc_revert_box_receipt(
  p_operation_id text,p_movimiento_id text,p_motivo text default '',p_box_action text default 'leave_pending'
) returns text language plpgsql security definer set search_path = ''
as $$
begin
  if p_box_action is null or p_box_action not in ('leave_pending','cancel') then
    raise exception 'Acción de caja inválida';
  end if;
  return public.afm_checked_reversal(p_operation_id,p_movimiento_id,p_motivo,p_box_action);
end;
$$;

revoke all on function public.rpc_receipt_context(text),
  public.rpc_revert_movement(text,text,text,text),public.rpc_revert_box_receipt(text,text,text,text)
  from public,anon;
grant execute on function public.rpc_receipt_context(text),
  public.rpc_revert_movement(text,text,text,text),public.rpc_revert_box_receipt(text,text,text,text)
  to authenticated;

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

  perform 1 from public.traslados t where v_box.id=any(t.caja_ids) and t.estado<>'cancelado'
    order by t.id for update;
  if found or nullif(v_box.traslado_codigo,'') is not null then
    raise exception 'La caja pertenece a un traslado.' using errcode='55000';
  end if;
  -- Repaired historical boxes can retain IDs. Every linked entry must
  -- have an intact compensating movement. Preserve those IDs as evidence.
  if exists(select 1 from jsonb_array_elements(v_box.items) i
            where coalesce((i->>'cantidadRecibida')::numeric,0)<>0)
     or exists(
       select 1 from (
         select unnest(v_box.ultima_recepcion_movimiento_ids) as id
         union
         select jsonb_array_elements_text(h->'movement_ids')
         from jsonb_array_elements(v_box.historial_eventos) h where h->>'tipo'='recepcion'
       ) refs
       left join public.movimientos m on m.id=refs.id
       left join public.movimientos r on r.id=m.revertido_por_id
       where (m.tipo='entrada' and m.revertido and r.tipo='reversion' and not r.revertido
           and r.movimiento_original_id=m.id and r.producto_id=m.producto_id
           and r.cantidad=m.cantidad and r.stock_posterior=r.stock_anterior-m.cantidad) is not true
     ) then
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
