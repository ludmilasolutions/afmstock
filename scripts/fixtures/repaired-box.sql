-- Disposable PGlite test fixture. Synthetic identifiers only.
begin;

do $$
declare
  v_box public.cajas%rowtype;
  v_product public.productos%rowtype;
  v_source public.movimientos%rowtype;
  v_reverse public.movimientos%rowtype;
  v_item jsonb;
  v_items jsonb := '[]'::jsonb;
  v_changed integer;
begin
  select * into strict v_box
  from public.cajas
  where codigo = 'C-000001'
  for update;

  if exists (
    select 1 from jsonb_array_elements(coalesce(v_box.historial_eventos, '[]'::jsonb)) e
    where e->>'tipo' = 'reparacion_coherencia_c1_2026'
  ) then
    raise notice 'C-000001 repair already applied; no-op';
    return;
  end if;

  if v_box.estado <> 'recibida_completa' or jsonb_array_length(v_box.items) <> 1 then
    raise exception 'Precondition failed: unexpected C-000001 state or item count';
  end if;

  select * into strict v_product
  from public.productos
  where id = 'mock-repaired-product'
  for update;
  if v_product.cantidad <> 40 then
    raise exception 'Precondition failed: product stock is %, expected 40', v_product.cantidad;
  end if;

  select * into strict v_source
  from public.movimientos
  where id = 'rec_mock_0';
  if v_source.producto_id <> v_product.id or v_source.tipo <> 'entrada'
     or v_source.cantidad <> 2 or not v_source.revertido
     or v_source.revertido_por_id <> 'rev_mock' then
    raise exception 'Precondition failed: original receipt differs from verified event';
  end if;

  select * into strict v_reverse
  from public.movimientos
  where id = 'rev_mock';
  if v_reverse.producto_id <> v_product.id or v_reverse.tipo <> 'reversion'
     or v_reverse.cantidad <> 2
     or v_reverse.movimiento_original_id <> v_source.id then
    raise exception 'Precondition failed: reversal linkage differs from verified event';
  end if;

  if exists (
    select 1 from public.movimientos
    where producto_id = v_product.id and created_at > v_reverse.created_at
  ) then
    raise exception 'Precondition failed: later product movements exist';
  end if;

  for v_item in select * from jsonb_array_elements(v_box.items)
  loop
    if v_item->>'productoId' <> v_product.id
       or (v_item->>'cantidadEsperada')::numeric <> 2
       or (v_item->>'cantidadRecibida')::numeric <> 2 then
      raise exception 'Precondition failed: C-000001 item differs from verified quantities/product';
    end if;
    v_items := v_items || jsonb_build_array(jsonb_set(v_item, '{cantidadRecibida}', '0'::jsonb));
  end loop;

  update public.cajas
  set items = v_items,
      estado = 'preparada',
      historial_eventos = coalesce(historial_eventos, '[]'::jsonb) || jsonb_build_array(jsonb_build_object(
        'tipo', 'reparacion_coherencia_c1_2026',
        'fecha', now()::text,
        'detalle', 'C-000001 reopened after the verified receipt was reversed; stock and movement history unchanged',
        'referencias', jsonb_build_array(v_source.id, v_reverse.id),
        'usuario', auth.jwt()->>'email',
        'version', v_box.version
      )),
      updated_at = now()
  where id = v_box.id;
  get diagnostics v_changed = row_count;
  if v_changed <> 1 then raise exception 'Unexpected repair row count: %', v_changed; end if;
end $$;

-- Postcondition checks run before transaction commit.
do $$
begin
  if (select cantidad from public.productos where id='mock-repaired-product') <> 40 then
    raise exception 'Postcondition failed: stock changed';
  end if;
  if (select count(*) from public.movimientos where id in ('rec_mock_0','rev_mock')) <> 2 then
    raise exception 'Postcondition failed: movement history changed';
  end if;
  if (select estado from public.cajas where codigo='C-000001') <> 'preparada'
     or (select (items->0->>'cantidadRecibida')::numeric from public.cajas where codigo='C-000001') <> 0 then
    raise exception 'Postcondition failed: box was not reopened';
  end if;
end $$;

commit;
