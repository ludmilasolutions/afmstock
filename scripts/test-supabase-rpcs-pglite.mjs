#!/usr/bin/env node
/** Isolated PostgreSQL WASM smoke and invariant tests. No remote connection. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const db = new PGlite();
const migrations = path.join(root, 'supabase', 'migrations');
const run = async (sql, params = []) => db.query(sql, params);
const value = async (sql, params = []) => (await run(sql, params)).rows[0];
const expectError = async (fn, pattern) => {
  let error;
  try { await fn(); } catch (e) { error = e; }
  assert.ok(error, 'Expected operation to fail');
  if (pattern) assert.match(error.message, pattern);
};

// Execute the actual RPCs with a client role. Owner access is used only for
// inspecting persisted rows, building the legacy fixture and injecting a fault.
async function checkReceiptReversal() {
  const client = async (sql, params = []) => {
    await run('set role authenticated');
    try {
      return (await value('select public.' + sql + ' as result', params)).result;
    } finally {
      await run('reset role');
    }
  };
  const context = id => client('rpc_receipt_context($1)', [id]);
  const reverse = (op, id, action, reason = 'Prueba') =>
    client('rpc_revert_box_receipt($1,$2,$3,$4)', [op, id, reason, action]);
  const create = (ids = ['smart-a']) => client('rpc_create_box($1::jsonb)', [
    JSON.stringify(ids.map(productoId => ({ productoId, cantidadEsperada: 2 }))),
  ]);
  const receive = (box, op, quantities, version = 1) => client(
    'rpc_receive_box_items($1,$2,$3,$4::jsonb)', [op, box.id, version, JSON.stringify(quantities)]
  );
  const snapshot = box => value(`
    select to_jsonb(c) as box,
      (select jsonb_object_agg(p.id, p.cantidad) from public.productos p where p.id like 'smart-%') as stocks,
      (select jsonb_agg(m order by m.id) from public.movimientos m where m.producto_id like 'smart-%') as ledger
    from public.cajas c where c.id=$1`, [box.id]);
  const unchanged = async (box, fn, pattern) => {
    const before = await snapshot(box);
    await expectError(fn, pattern);
    assert.deepEqual(await snapshot(box), before, 'failed reversal must preserve box, history, stocks and movements');
  };
  for (const id of ['smart-a', 'smart-b']) {
    await client("rpc_create_product_with_stock($1,$2,$2,$2,'','','',40)", ['create-' + id, id]);
  }
  const single = await create();
  await receive(single, 'smart-partial', { 'smart-a': 1 });
  const original = 'smart-partial_0';
  const initial = await snapshot(single);
  assert.equal(initial.box.estado, 'recibida_parcial');
  assert.equal(initial.stocks['smart-a'], 41);
  const preview = await context(original);
  assert.equal(preview.boxId, single.id);
  assert.equal(preview.codigo, single.codigo);
  assert.equal(preview.blockedReason, null);

  const claims = (await value("select current_setting('request.jwt.claims') claims")).claims;
  await run("select set_config('request.jwt.claims','{}',false)");
  try {
    await expectError(() => context(original), /autorizado|permiso/i);
    await unchanged(single, () => reverse('smart-denied', original, 'cancel'), /autorizado|permiso/i);
  } finally {
    await run("select set_config('request.jwt.claims',$1,false)", [claims]);
  }
  for (const invalid of [null, 'other']) {
    await unchanged(single, () => reverse('smart-invalid', original, invalid));
  }
  assert.equal(await context('movement-in-1'), null);
  await unchanged(single, () => reverse('smart-ordinary', 'movement-in-1', 'cancel'));
  assert.equal((await value("select revertido from public.movimientos where id='movement-in-1'")).revertido, false);

  const reopen = () => reverse('smart-reopen', original, 'leave_pending');
  assert.equal(await reopen(), 'smart-reopen');
  const reopened = await snapshot(single);
  assert.equal(reopened.box.estado, 'preparada');
  assert.equal(reopened.box.items[0].cantidadRecibida, 0);
  assert.equal(reopened.stocks['smart-a'], 40);
  assert.deepEqual(reopened.box.historial_eventos.slice(0, initial.box.historial_eventos.length), initial.box.historial_eventos);
  assert.ok(reopened.box.historial_eventos.length > initial.box.historial_eventos.length);
  assert.equal(reopened.ledger.length, initial.ledger.length + 1);
  assert.equal(reopened.ledger.find(m => m.id === original).revertido_por_id, 'smart-reopen');
  assert.equal(reopened.ledger.find(m => m.id === 'smart-reopen').movimiento_original_id, original);
  assert.equal(await reopen(), 'smart-reopen');
  assert.deepEqual(await snapshot(single), reopened);
  await unchanged(single, () => reverse('smart-reopen', original, 'cancel'));
  await unchanged(single, () => reverse('smart-reopen', original, 'leave_pending', 'Otro motivo'));
  await unchanged(single, () => reverse('smart-twice', original, 'leave_pending'));

  await receive(single, 'smart-complete', { 'smart-a': 2 }, reopened.box.version);
  const completed = await snapshot(single);
  assert.equal(completed.box.estado, 'recibida_completa');
  assert.equal(completed.stocks['smart-a'], 42);
  assert.equal(await reopen(), 'smart-reopen');
  assert.deepEqual(await snapshot(single), completed, 'late retry must not affect the newer receipt');

  // Fail after the compensating movement has been inserted. This catches a
  // cancellation implemented outside the reversal transaction.
  const cancel = () => reverse('smart-cancel', 'smart-complete_0', 'cancel');
  await db.exec(`
    create function public.qa_fail_cancel() returns trigger language plpgsql as $$
    begin
      if exists (select 1 from public.movimientos where id='smart-cancel') then
        raise exception 'qa rollback after compensation';
      end if;
      return new;
    end $$;
    create trigger qa_cancel after update on public.cajas
      for each row when (new.estado='cancelada') execute function public.qa_fail_cancel();`);
  try {
    await unchanged(single, cancel, /qa rollback after compensation/);
  } finally {
    await db.exec('drop trigger qa_cancel on public.cajas; drop function public.qa_fail_cancel();');
  }
  assert.equal(await cancel(), 'smart-cancel');
  const cancelled = await snapshot(single);
  assert.equal(cancelled.box.estado, 'cancelada');
  assert.equal(cancelled.box.items[0].cantidadRecibida, 0);
  assert.equal(cancelled.stocks['smart-a'], 40);
  assert.equal(cancelled.ledger.length, completed.ledger.length + 1);
  assert.deepEqual(cancelled.box.historial_eventos.slice(0, completed.box.historial_eventos.length), completed.box.historial_eventos);
  assert.ok(cancelled.box.historial_eventos.length > completed.box.historial_eventos.length);
  assert.equal(await cancel(), 'smart-cancel');
  assert.deepEqual(await snapshot(single), cancelled);
  await unchanged(single, () => reverse('smart-cancel', 'smart-complete_0', 'leave_pending'));
  await unchanged(single, () => receive(single, 'smart-closed', { 'smart-a': 1 }, cancelled.box.version));

  const multi = await create(['smart-a', 'smart-b']);
  await receive(multi, 'smart-multi', { 'smart-a': 2, 'smart-b': 2 });
  assert.match((await context('smart-multi_0')).blockedReason, /recib|recepc/i);
  await unchanged(multi, () => reverse('smart-blocked', 'smart-multi_0', 'cancel'), /recib|recepc/i);
  await reverse('smart-split', 'smart-multi_0', 'leave_pending');
  const partial = await snapshot(multi);
  assert.deepEqual(partial.stocks, { 'smart-a': 40, 'smart-b': 42 });
  assert.equal(partial.box.estado, 'recibida_parcial');
  assert.deepEqual(partial.box.items.map(item => item.cantidadRecibida), [0, 2]);
  assert.equal(partial.ledger.find(m => m.id === 'smart-multi_1').revertido, false);
  await reverse('smart-last', 'smart-multi_1', 'cancel');
  assert.equal((await snapshot(multi)).box.estado, 'cancelada');

  // Two receipts for the same SKU. The first movement is now only in history.
  const split = await create();
  await receive(split, 'smart-first', { 'smart-a': 1 });
  await receive(split, 'smart-second', { 'smart-a': 1 }, (await snapshot(split)).box.version);
  await unchanged(split, () => reverse('smart-older', 'smart-first_0', 'cancel'), /recib|recepc/i);
  await unchanged(split, () => reverse('smart-newer', 'smart-second_0', 'cancel'), /recib|recepc/i);
  await reverse('smart-older', 'smart-first_0', 'leave_pending');
  assert.equal((await snapshot(split)).box.items[0].cantidadRecibida, 1);
  assert.equal((await snapshot(split)).stocks['smart-a'], 41);
  await reverse('smart-newer', 'smart-second_0', 'cancel');

  const legacy = await create();
  await receive(legacy, 'smart-legacy', { 'smart-a': 2 });
  await run("update public.cajas set historial_eventos='[]'::jsonb where id=$1", [legacy.id]);
  assert.equal((await context('smart-legacy_0')).boxId, legacy.id);
  await reverse('smart-historic', 'smart-legacy_0', 'leave_pending');
  assert.equal((await snapshot(legacy)).box.estado, 'preparada');
  assert.equal((await snapshot(legacy)).stocks['smart-a'], 40);

  const linked = await create();
  await client("rpc_create_transfer('smart-transfer',$1::text[])", [[linked.id]]);
  await receive(linked, 'smart-linked', { 'smart-a': 2 });
  assert.match((await context('smart-linked_0')).blockedReason, /traslado/i);
  await unchanged(linked, () => reverse('smart-linked-denied', 'smart-linked_0', 'cancel'), /traslado/i);
  console.log('Smart receipt reversal PASS: authenticated RPCs, context, partial/full, reopen, re-receive, cancel, retries, conflicts, legacy, transfer, authorization and injected rollback.');
}

try {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
    CREATE TABLE storage.buckets(id text primary key,name text,public boolean);
    CREATE TABLE storage.objects(id bigint generated always as identity primary key,bucket_id text);`);
  for (const file of fs.readdirSync(migrations).filter(f => f.endsWith('.sql')).sort()) {
    let sql = fs.readFileSync(path.join(migrations, file), 'utf8')
      .replace(/create extension if not exists pgcrypto;/ig, '')
      .replace(/alter publication supabase_realtime add table[\s\S]*?public\.deposito_config;/ig, '');
    await db.exec(sql);
  }
  await run(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ email: 'ferreteriacarnevale@gmail.com' })]);

  assert.equal((await run(`select public.rpc_create_product_with_stock('op-create','p1','X1','Producto uno','','','',40,5)`)).rows[0].rpc_create_product_with_stock, 'p1');
  assert.equal((await run(`select public.rpc_create_product_with_stock('op-create','p1','X1','Producto uno','','','',40,5)`)).rows[0].rpc_create_product_with_stock, 'p1');
  await expectError(() => run(`select public.rpc_create_product_with_stock('op-create','p1','X1','Producto uno','','','',41,5)`), /datos diferentes/i);
  await run(`select public.rpc_execute_stock_movement('movement-in-1','p1','entrada',2,'test')`);
  await run(`select public.rpc_execute_stock_movement('movement-out-1','p1','salida',2,'test')`);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '40');
  await run(`select public.rpc_execute_stock_movement('movement-in-1','p1','entrada',2,'test')`);
  assert.equal((await value(`select count(*)::int n from public.movimientos where operation_id='movement-in-1'`)).n, 1);
  await expectError(() => run(`select public.rpc_execute_stock_movement('movement-bad-out','p1','salida',999,'test')`), /Stock insuficiente/);
  await expectError(() => run(`select public.rpc_execute_stock_movement('movement-in-1','p1','entrada',3,'test')`), /datos diferentes/i);
  await expectError(() => run(`select public.rpc_execute_stock_movement('bad-zero','p1','entrada',0,'test')`), /mayor a 0/);

  const box = (await run(`select public.rpc_create_box($1::jsonb,'fixture',false)`, [JSON.stringify([{ productoId: 'p1', productoNombre: 'Producto uno', productoCodigo: 'X1', cantidadEsperada: 2, cantidadRecibida: 0 }])])).rows[0].rpc_create_box;
  const b = typeof box === 'string' ? JSON.parse(box) : box;
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '40', 'box prep must preserve stock');
  const canonicalRaw = (await run(`select public.rpc_create_box($1::jsonb,'canonical',false,'box-create-op-0001')`, [JSON.stringify([{productoId:'p1',productoNombre:'tampered name',productoCodigo:'BAD',cantidadEsperada:3,cantidadRecibida:99}])])).rows[0].rpc_create_box;
  const canonicalBox = typeof canonicalRaw === 'string' ? JSON.parse(canonicalRaw) : canonicalRaw;
  const canonicalRow = await value(`select items->0->>'productoNombre' nombre,items->0->>'productoCodigo' codigo,items->0->>'cantidadRecibida' recibido from public.cajas where id=$1`,[canonicalBox.id]);
  assert.equal(canonicalRow.nombre,'Producto uno'); assert.equal(canonicalRow.codigo,'X1'); assert.equal(canonicalRow.recibido,'0');
  const canonicalRetry=(await run(`select public.rpc_create_box($1::jsonb,'canonical',false,'box-create-op-0001')`,[JSON.stringify([{productoId:'p1',productoNombre:'tampered name',productoCodigo:'BAD',cantidadEsperada:3,cantidadRecibida:99}])])).rows[0].rpc_create_box;
  assert.equal(canonicalRetry.id,canonicalBox.id); assert.equal(canonicalRetry.idempotent,true);
  await expectError(()=>run(`select public.rpc_create_box($1::jsonb,'different',false,'box-create-op-0001')`,[JSON.stringify([{productoId:'p1',productoNombre:'tampered name',productoCodigo:'BAD',cantidadEsperada:3,cantidadRecibida:99}])]),/datos diferentes/i);
  await expectError(()=>run(`select public.rpc_create_box('null'::jsonb,'',false)`),/lista de productos/i);
  await expectError(()=>run(`select public.rpc_create_box('{}'::jsonb,'',false)`),/lista de productos/i);
  await expectError(()=>run(`select public.rpc_create_box('[]'::jsonb,'',false)`),/al menos un producto/i);
  await expectError(()=>run(`select public.rpc_create_box($1::jsonb,'',false)`,[JSON.stringify(Array.from({length:51},(_,i)=>({productoId:`p${i}`,productoNombre:`P${i}`,productoCodigo:`C${i}`,cantidadEsperada:1}))) ]),/máximo 50/i);
  await expectError(()=>run(`select public.rpc_create_box($1::jsonb,'',false)`,[JSON.stringify([{productoId:'p1',productoNombre:'P',productoCodigo:'X1',cantidadEsperada:-1}])]),/cantidad esperada mayor que 0/i);
  await expectError(()=>run(`select public.rpc_create_box($1::jsonb,'',false)`,[JSON.stringify([{productoId:'p1',productoNombre:'P',productoCodigo:'X1',cantidadEsperada:1},{productoId:'p1',productoNombre:'P',productoCodigo:'X1',cantidadEsperada:2}])]),/repitas un producto/i);
  await expectError(()=>run(`select public.rpc_create_box($1::jsonb,'',false)`,[JSON.stringify([{productoId:'missing',productoNombre:'P',productoCodigo:'X1',cantidadEsperada:1}])]),/inexistentes/i);

  // Box cancellation is isolated, idempotent, and must not create stock ledger rows.
  const cancelBoxRaw = (await run(`select public.rpc_create_box($1::jsonb,'cancel fixture',false)`, [JSON.stringify([{ productoId:'p1',productoNombre:'Producto uno',productoCodigo:'X1',cantidadEsperada:1,cantidadRecibida:0 }])])).rows[0].rpc_create_box;
  const cancelBox = typeof cancelBoxRaw === 'string' ? JSON.parse(cancelBoxRaw) : cancelBoxRaw;
  const movementsBeforeCancel = (await value(`select count(*)::int n from public.movimientos`)).n;
  const cancelFirst = (await run(`select public.rpc_cancel_box('cancel_c_fixture_v1',$1,'fixture')`, [cancelBox.id])).rows[0].rpc_cancel_box;
  const cancelAgain = (await run(`select public.rpc_cancel_box('cancel_c_fixture_v1',$1,'fixture')`, [cancelBox.id])).rows[0].rpc_cancel_box;
  assert.equal(cancelFirst.estado, 'cancelada'); assert.equal(cancelFirst.idempotent, false);
  assert.equal(cancelAgain.idempotent, true);
  assert.equal((await value(`select estado from public.cajas where id=$1`, [cancelBox.id])).estado, 'cancelada');
  assert.equal((await value(`select count(*)::int n from public.movimientos`)).n, movementsBeforeCancel);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '40');
  await expectError(() => run(`select public.rpc_receive_box_items('cancel-receive',$1,1,'{"p1":1}'::jsonb,'','test')`, [cancelBox.id]), /cancelad|estado/i);
  const partialBoxRaw = (await run(`select public.rpc_create_box($1::jsonb,'partial fixture',false)`, [JSON.stringify([{ productoId:'p1',productoNombre:'Producto uno',productoCodigo:'X1',cantidadEsperada:1,cantidadRecibida:1 }])])).rows[0].rpc_create_box;
  const partialBox = typeof partialBoxRaw === 'string' ? JSON.parse(partialBoxRaw) : partialBoxRaw;
  await run(`update public.cajas set estado='recibida_parcial',items=jsonb_set(items,'{0,cantidadRecibida}','1'::jsonb) where id=$1`,[partialBox.id]);
  await expectError(() => run(`select public.rpc_cancel_box('cancel_partial_fixture',$1,'fixture')`, [partialBox.id]), /unidades recibidas|incompatible/i);

  await run(`select public.rpc_receive_box_items('receive-box-op-1',$1,1,$2::jsonb,'','test')`, [b.id, JSON.stringify({ p1: 2 })]);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '42');
  const movementCountAfterReceive=(await value(`select count(*)::int n from public.movimientos`)).n;
  await run(`select public.rpc_receive_box_items('receive-box-op-1',$1,1,$2::jsonb,'','test')`, [b.id, JSON.stringify({ p1: 2 })]);
  assert.equal((await value(`select count(*)::int n from public.movimientos`)).n,movementCountAfterReceive);
  await expectError(()=>run(`select public.rpc_receive_box_items('receive-box-op-1',$1,1,$2::jsonb,'','test')`,[b.id,JSON.stringify({p1:1})]),/datos diferentes/i);
  await run(`select public.rpc_revert_movement('reversal-op-1','receive-box-op-1_0','test','test')`);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '40');
  await run(`select public.rpc_revert_movement('reversal-op-1','receive-box-op-1_0','test','test')`);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '40');
  const boxState = await value(`select estado, items->0->>'cantidadRecibida' recibido from public.cajas where id=$1`, [b.id]);
  assert.equal(boxState.estado, 'preparada'); assert.equal(boxState.recibido, '0');

  await run(`insert into public.conteos(id,codigo,alcance,estado,items,fecha_inicio_ms) values('cnt1','CNT-1','general','finalizado',$1::jsonb,1)`, [JSON.stringify([{productoId:'p1',productoNombre:'Producto uno',productoCodigo:'X1',stockTeoricoInicio:40,cantidadFisica:45}])]);
  await run(`select public.rpc_reconcile_count_item('count-op','cnt1','p1',45,'test','test')`);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '45');
  const reconciledCount = await value(`select estado,items->0->>'conciliado' conciliado,items->0->>'cantidadFisica' fisica from public.conteos where id='cnt1'`);
  assert.equal(reconciledCount.estado, 'conciliado'); assert.equal(reconciledCount.conciliado, 'true'); assert.equal(reconciledCount.fisica, '45');
  await run(`select public.rpc_reconcile_count_item('count-op','cnt1','p1',45,'test','test')`);
  await expectError(() => run(`select public.rpc_reconcile_count_item('count-other','cnt1','p1',46,'test','test')`), /ya fue conciliado|estado/i);

  await run(`select public.rpc_create_product_with_stock('op-create2','p2','X2','Producto dos','','','',5,5)`);
  await run(`select public.rpc_merge_products('merge-op-001','p1','p2',50,'test','test')`);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '50');
  assert.equal((await value(`select archivado,unificado_en_id from public.productos where id='p2'`)).archivado, true);
  const movementsBeforeMergeReplay = (await value(`select count(*)::int n from public.movimientos`)).n;
  await run(`select public.rpc_merge_products('merge-op-001','p1','p2',50,'test','test')`);
  assert.equal((await value(`select count(*)::int n from public.movimientos`)).n,movementsBeforeMergeReplay);
  await expectError(() => run(`select public.rpc_merge_products('merge-op-001','p1','p2',51,'test','test')`), /datos diferentes/i);
  await run(`select public.rpc_create_product_with_stock('op-create-p5','p5','X5','Producto cinco','','','',5,5)`);
  await expectError(() => run(`select public.rpc_merge_products('merge-missing-primary','not-found','p5',5,'test','test')`), /principal no encontrado/i);
  const secondaryAfterInvalidMerge=await value(`select cantidad,archivado,unificado_en_id from public.productos where id='p5'`);
  assert.equal(secondaryAfterInvalidMerge.cantidad,'5'); assert.equal(secondaryAfterInvalidMerge.archivado,false); assert.equal(secondaryAfterInvalidMerge.unificado_en_id,null);

  // Transfer, count lifecycle and draft processing all stay inside Supabase transactions.
  const transfer = (await run(`select public.rpc_create_transfer('transfer-fixture-001',$1::text[],'fixture','test')`, [[b.id]])).rows[0].rpc_create_transfer;
  assert.equal(transfer.id, 'transfer-fixture-001');
  assert.equal((await value(`select estado from public.cajas where id=$1`, [b.id])).estado, 'en_traslado');
  assert.equal((await run(`select public.rpc_create_transfer('transfer-fixture-001',$1::text[],'fixture','test')`, [[b.id]])).rows[0].rpc_create_transfer.idempotent, true);
  await expectError(() => run(`select public.rpc_create_transfer('transfer-other-001',$1::text[],'fixture','test')`, [[b.id]]), /no están disponibles/i);

  const countItems = [{productoId:'p1',productoNombre:'Producto uno',productoCodigo:'X1',stockTeoricoInicio:50,cantidadFisica:null}];
  const createdCount = (await run(`select public.rpc_create_count_session('count-create-op','general','Todo el depósito',true,$1::jsonb,'fixture')`, [JSON.stringify(countItems)])).rows[0].rpc_create_count_session;
  assert.equal((await run(`select public.rpc_create_count_session('count-create-op','general','Todo el depósito',true,$1::jsonb,'fixture')`, [JSON.stringify(countItems)])).rows[0].rpc_create_count_session.idempotent, true);
  const progressedItems = [{...countItems[0], cantidadFisica:51}];
  await run(`select public.rpc_save_count_progress($1,$2::jsonb,'finalizado')`, [createdCount.id, JSON.stringify(progressedItems)]);
  await run(`select public.rpc_reconcile_count_item('count-created-reconcile',$1,'p1',51,'fixture','test')`, [createdCount.id]);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '51');
  assert.equal((await value(`select estado,items->0->>'conciliado' conciliado from public.conteos where id=$1`, [createdCount.id])).estado, 'conciliado');

  await run(`insert into public.borradores(id,texto) values('draft-fixture-1','fixture note')`);
  await run(`select public.rpc_process_draft_to_stock('draft-op-fixture-001','draft-fixture-1','p1','entrada',3,'fixture','ferreteriacarnevale@gmail.com')`);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '54');
  assert.equal((await run(`select public.rpc_process_draft_to_stock('draft-op-fixture-001','draft-fixture-1','p1','entrada',3,'fixture','ferreteriacarnevale@gmail.com')`)).rows[0].rpc_process_draft_to_stock.idempotent, true);
  await expectError(() => run(`select public.rpc_process_draft_to_stock('draft-op-other-001','draft-fixture-1','p1','entrada',4,'different','ferreteriacarnevale@gmail.com')`), /ya fue procesado/i);

  const editBoxRaw = (await run(`select public.rpc_create_box($1::jsonb,'draft fixture',true)`, [JSON.stringify([{productoId:'p1',productoNombre:'Producto uno',productoCodigo:'X1',cantidadEsperada:1,cantidadRecibida:0}])])).rows[0].rpc_create_box;
  const editBox = typeof editBoxRaw === 'string' ? JSON.parse(editBoxRaw) : editBoxRaw;
  const editedBox = [{productoId:'p1',productoNombre:'Producto uno',productoCodigo:'X1',cantidadEsperada:2,cantidadRecibida:0}];
  await run(`select public.rpc_update_box('box-edit-fixture-001',$1,1,$2::jsonb,'editada','ajuste')`, [editBox.id,JSON.stringify(editedBox)]);
  assert.equal((await run(`select public.rpc_update_box('box-edit-fixture-001',$1,1,$2::jsonb,'editada','ajuste')`, [editBox.id,JSON.stringify(editedBox)])).rows[0].rpc_update_box.idempotent,true);
  await run(`select public.rpc_transition_box('box-prep-fixture-001',$1,'preparada','Lista')`,[editBox.id]);
  await run(`select public.rpc_record_box_print($1,2)`,[editBox.id]);
  assert.equal((await value(`select estado,ultima_version_impresa from public.cajas where id=$1`,[editBox.id])).estado,'preparada');

  // Atomic rollback: first item valid, second item has insufficient stock.
  await run(`select public.rpc_create_product_with_stock('op-create3','p3','X3','Producto tres','','','',1,5)`);
  const before = (await value(`select count(*)::int n from public.movimientos`)).n;
  await expectError(() => run(`select public.rpc_confirm_multi_withdrawal('withdrawal-fail',$1::jsonb,'','test')`, [JSON.stringify([{ productoId:'p1',productoNombre:'Producto uno',productoCodigo:'X1',cantidad:1 },{ productoId:'p3',productoNombre:'Producto tres',productoCodigo:'X3',cantidad:99 }])]), /stock insuficiente/i);
  assert.equal((await value(`select count(*)::int n from public.movimientos`)).n, before, 'failed multi-withdrawal must roll back every movement');
  assert.equal((await value(`select count(*)::int n from public.retiros where operation_id='withdrawal-fail'`)).n, 0);

  await run(`select public.rpc_update_product_metadata('edit-p3-001','p3','{"nombre":"Producto tres editado","codigo":"X3-EDIT"}'::jsonb)`);
  assert.equal((await value(`select nombre,codigo from public.productos where id='p3'`)).nombre, 'Producto tres editado');
  assert.equal((await value(`select count(*)::int n from public.historial_ediciones where id='edit-p3-001'`)).n, 1);
  await expectError(() => run(`select public.rpc_update_product_metadata('edit-p3-duplicate','p3','{"codigo":"X1"}'::jsonb)`), /código ya está asignado/i);
  await expectError(() => run(`select public.rpc_update_product_metadata('edit-p3-stock','p3','{"cantidad":99}'::jsonb)`), /campos no permitidos/i);
  await expectError(() => run(`select public.rpc_set_product_archived('archive-p3-fail','p3',true)`), /stock 0/i);
  await run(`select public.rpc_execute_stock_movement('p3-zero-stock','p3','salida',1,'fixture')`);
  await run(`select public.rpc_set_product_archived('archive-p3-ok','p3',true)`);
  await expectError(() => run(`select public.rpc_execute_stock_movement('p3-archived','p3','entrada',1,'fixture')`), /archivado/i);
  await run(`select public.rpc_set_product_archived('restore-p3-ok','p3',false)`);
  assert.equal((await value(`select archivado from public.productos where id='p3'`)).archivado, false);

  // 50-item receipt and multi-item withdrawal, still entirely synthetic.
  const fiftyItems = [];
  const fiftyQuantities = {};
  for (let i=0;i<50;i++) {
    const id=`bulk-${i}`;
    await run(`select public.rpc_create_product_with_stock($1,$2,$3,$4,'','','',10,5)`, [`mk-op-${i}-1`,id,`B${i}`,`Producto ${i}`]);
    fiftyItems.push({productoId:id,productoNombre:`Producto ${i}`,productoCodigo:`B${i}`,cantidadEsperada:2,cantidadRecibida:0});
    fiftyQuantities[id]=2;
  }

  // =========================================================================
  // Multi-Direct Income (v4.3.0): 1, 5, 20, 50 products, errors, rollback,
  // idempotency, payload conflict, auth, individual reversal.
  // =========================================================================
  const runMultiIncome = async (opId, items, obs = '') => {
    await run('set role authenticated');
    try {
      return (await value(
        `select public.rpc_confirm_multi_direct_income($1, $2::jsonb, $3) as res`,
        [opId, JSON.stringify(items), obs]
      )).res;
    } finally {
      await run('reset role');
    }
  };

  // 1 product
  const inc1 = await runMultiIncome('inc-op-1-0001', [{ productoId: 'bulk-0', cantidad: 3 }], 'Lote 1');
  assert.equal(inc1.codigo, 'I-000001');
  assert.equal(inc1.itemCount, 1);
  assert.equal(Number(inc1.totalUnits), 3);
  assert.equal(inc1.idempotent, false);
  assert.equal(Number(inc1.results[0].stockAnterior), 10);
  assert.equal(Number(inc1.results[0].stockPosterior), 13);
  assert.equal((await value(`select cantidad from public.productos where id='bulk-0'`)).cantidad, '13');

  // Idempotent retry (same operationId & payload)
  const inc1Retry = await runMultiIncome('inc-op-1-0001', [{ productoId: 'bulk-0', cantidad: 3 }], 'Lote 1');
  assert.equal(inc1Retry.idempotent, true);
  assert.equal(inc1Retry.codigo, 'I-000001');
  assert.equal((await value(`select cantidad from public.productos where id='bulk-0'`)).cantidad, '13');

  // Payload conflict on same operationId
  await expectError(
    () => runMultiIncome('inc-op-1-0001', [{ productoId: 'bulk-0', cantidad: 4 }], 'Lote 1'),
    /datos diferentes/i
  );

  // 5 products + reordered idempotent retry
  const items5 = Array.from({ length: 5 }, (_, i) => ({ productoId: `bulk-${i + 1}`, cantidad: i + 1 }));
  const inc5 = await runMultiIncome('inc-op-5-0001', items5, 'Lote 5');
  assert.equal(inc5.itemCount, 5);
  assert.equal(Number(inc5.totalUnits), 15);
  const inc5Reordered = await runMultiIncome('inc-op-5-0001', [...items5].reverse(), 'Lote 5');
  assert.equal(inc5Reordered.idempotent, true);
  assert.equal(inc5Reordered.codigo, inc5.codigo);

  // 20 products
  const items20 = Array.from({ length: 20 }, (_, i) => ({ productoId: `bulk-${i + 10}`, cantidad: 2 }));
  const inc20 = await runMultiIncome('inc-op-20-0001', items20, 'Lote 20');
  assert.equal(inc20.itemCount, 20);
  assert.equal(Number(inc20.totalUnits), 40);

  // 50 products (max allowed)
  const items50 = Array.from({ length: 50 }, (_, i) => ({ productoId: `bulk-${i}`, cantidad: 1 }));
  const inc50 = await runMultiIncome('inc-op-50-0001', items50, 'Lote 50');
  assert.equal(inc50.itemCount, 50);
  assert.equal(Number(inc50.totalUnits), 50);
  assert.equal((await value(`select count(*)::int n from public.movimientos where left(operation_id, length('inc-op-50-0001') + 1) = 'inc-op-50-0001_'`)).n, 50);

  // Validation errors: empty, >50, 0/negative/fractional, duplicate, missing, archived, unified
  await expectError(() => runMultiIncome('inc-bad-empty', []), /entre 1 y 50/i);
  await expectError(() => runMultiIncome('inc-bad-51', Array.from({ length: 51 }, (_, i) => ({ productoId: `bulk-${i}`, cantidad: 1 }))), /entre 1 y 50/i);
  await expectError(() => runMultiIncome('inc-bad-zero', [{ productoId: 'bulk-0', cantidad: 0 }]), /entero mayor a 0/i);
  await expectError(() => runMultiIncome('inc-bad-neg', [{ productoId: 'bulk-0', cantidad: -2 }]), /entero mayor a 0/i);
  await expectError(() => runMultiIncome('inc-bad-frac', [{ productoId: 'bulk-0', cantidad: 1.5 }]), /entero mayor a 0/i);
  await expectError(() => runMultiIncome('inc-bad-dup', [{ productoId: 'bulk-0', cantidad: 1 }, { productoId: 'bulk-0', cantidad: 2 }]), /No repitas/i);
  await expectError(() => runMultiIncome('inc-bad-miss', [{ productoId: 'bulk-0', cantidad: 1 }, { productoId: 'no-existe', cantidad: 1 }]), /inexistentes/i);

  // Archived product rejected without partial stock mutation on bulk-0
  const stockBulk0Before = (await value(`select cantidad from public.productos where id='bulk-0'`)).cantidad;
  await run(`select public.rpc_create_product_with_stock('mk-arch-inc','inc-arch','IA','Archivado','','','',0,5)`);
  await run(`select public.rpc_set_product_archived('arch-op-inc','inc-arch',true)`);
  await expectError(() => runMultiIncome('inc-bad-arch', [{ productoId: 'bulk-0', cantidad: 5 }, { productoId: 'inc-arch', cantidad: 2 }]), /archivados/i);
  assert.equal((await value(`select cantidad from public.productos where id='bulk-0'`)).cantidad, stockBulk0Before);

  // Mid-batch injected failure -> 100% atomic rollback
  const movCountBeforeFault = (await value(`select count(*)::int n from public.movimientos`)).n;
  await db.exec(`
    create function public.qa_fail_mid_income() returns trigger language plpgsql as $$
    begin
      if new.id = 'inc-fault-0001_2' then
        raise exception 'qa mid-batch fault';
      end if;
      return new;
    end $$;
    create trigger qa_mid_income before insert on public.movimientos
      for each row execute function public.qa_fail_mid_income();`);
  try {
    await expectError(
      () => runMultiIncome('inc-fault-0001', [
        { productoId: 'bulk-0', cantidad: 5 },
        { productoId: 'bulk-1', cantidad: 5 },
        { productoId: 'bulk-2', cantidad: 5 },
      ]),
      /qa mid-batch fault/
    );
  } finally {
    await db.exec('drop trigger qa_mid_income on public.movimientos; drop function public.qa_fail_mid_income();');
  }
  assert.equal((await value(`select cantidad from public.productos where id='bulk-0'`)).cantidad, stockBulk0Before);
  assert.equal((await value(`select count(*)::int n from public.movimientos`)).n, movCountBeforeFault);

  // Unauthorized identity rejected
  await run(`select set_config('request.jwt.claims','{}',false)`);
  await expectError(() => runMultiIncome('inc-unauth-01', [{ productoId: 'bulk-0', cantidad: 1 }]), /No autorizado/);
  await run(`select set_config('request.jwt.claims',$1,false)`, [JSON.stringify({ email: 'ferreteriacarnevale@gmail.com' })]);

  // Individual reversal of one movement generated by multi-direct-income
  const revTargetId = inc1.results[0].movimientoId;
  await run(`select public.rpc_revert_movement('rev-inc-1-0001', $1, 'Error de carga', 'test')`, [revTargetId]);
  assert.equal((await value(`select cantidad from public.productos where id='bulk-0'`)).cantidad, String(Number(stockBulk0Before) - 3));
  assert.equal((await value(`select revertido from public.movimientos where id=$1`, [revTargetId])).revertido, true);
  console.log('Multi-direct income PASS: 1/5/20/50 items, idempotency, conflict, validation, mid-batch rollback, auth, and individual reversal.');
  const bigBoxRaw=(await run(`select public.rpc_create_box($1::jsonb,'50 fixture',false)`,[JSON.stringify(fiftyItems)])).rows[0].rpc_create_box;
  const bigBox=typeof bigBoxRaw==='string'?JSON.parse(bigBoxRaw):bigBoxRaw;
  await run(`select public.rpc_receive_box_items('receive-box-50',$1,1,$2::jsonb,'','test')`,[bigBox.id,JSON.stringify(fiftyQuantities)]);
  assert.equal((await value(`select count(*)::int n from public.movimientos where left(operation_id,length('receive-box-50')+1)='receive-box-50_'`)).n,50);
  const wdItems=[{productoId:'bulk-0',productoNombre:'Producto 0',productoCodigo:'B0',cantidad:1},{productoId:'bulk-1',productoNombre:'Producto 1',productoCodigo:'B1',cantidad:2}];
  const wd=(await run(`select public.rpc_confirm_multi_withdrawal('withdrawal-ok',$1::jsonb,'','test')`,[JSON.stringify(wdItems)])).rows[0].rpc_confirm_multi_withdrawal;
  assert.ok(wd);
  const wdRetry=(await run(`select public.rpc_confirm_multi_withdrawal('withdrawal-ok',$1::jsonb,'','test')`,[JSON.stringify(wdItems)])).rows[0].rpc_confirm_multi_withdrawal;
  assert.equal(wdRetry.idempotent,true);
  await expectError(()=>run(`select public.rpc_confirm_multi_withdrawal('withdrawal-ok',$1::jsonb,'different','test')`,[JSON.stringify(wdItems)]),/datos diferentes/i);

  await run(`select set_config('request.jwt.claims','{}',false)`);
  await expectError(() => run(`select public.rpc_create_box('[]'::jsonb,'',false)`), /No autorizado/);
  await run(`select set_config('request.jwt.claims',$1,false)`,[JSON.stringify({email:'ferreteriacarnevale@gmail.com'})]);
  await expectError(() => run(`update public.productos set cantidad=999 where id='p1'`), /Modificación directa/);

  // 100 sequential operations; this is not a concurrency test.
  for (let i=0;i<100;i++) {
    await run(`select public.rpc_execute_stock_movement($1,'p1','entrada',1,'sequential fixture')`, [`seq-op-${i}`]);
  }
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '154');
  const security = await value(`select prosecdef,proconfig from pg_proc where oid='public.rpc_create_box(jsonb,text,boolean,text)'::regprocedure`);
  assert.equal(security.prosecdef, true); assert.ok(security.proconfig.includes('search_path=""'));
  await checkReceiptReversal();
  const rpcAcl=await run(`select p.proname,has_function_privilege('anon',p.oid,'execute') anon_exec,has_function_privilege('authenticated',p.oid,'execute') auth_exec from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('rpc_execute_stock_movement','rpc_create_box','rpc_revert_movement','rpc_receive_box_items','rpc_confirm_multi_withdrawal','rpc_confirm_multi_direct_income','rpc_reconcile_count_item','rpc_create_product_with_stock','rpc_merge_products','rpc_cancel_box','rpc_create_transfer','rpc_create_count_session','rpc_save_count_progress','rpc_process_draft_to_stock','rpc_update_product_metadata','rpc_set_product_archived','rpc_update_box','rpc_transition_box','rpc_record_box_print','rpc_receipt_context','rpc_revert_box_receipt') order by p.proname`);
  assert.equal(rpcAcl.rows.length,21,'expected 21 business and workflow RPCs');
  for(const row of rpcAcl.rows){assert.equal(row.anon_exec,false,`${row.proname} must reject anon EXECUTE`);assert.equal(row.auth_exec,true,`${row.proname} must permit authenticated EXECUTE`)}

  // Replay the proposed C-000001 repair against a disposable exact-case fixture.
  await run(`delete from public.cajas`);
  await run(`insert into public.productos(id,codigo,nombre,cantidad) values('mock-repaired-product','LC1','Producto de prueba',40)`);
  await run(`insert into public.cajas(id,codigo,estado,items) values('c1-box','C-000001','recibida_completa',$1::jsonb)`,[JSON.stringify([{productoId:'mock-repaired-product',productoNombre:'Producto de prueba',cantidadEsperada:2,cantidadRecibida:2}])]);
  await run(`insert into public.movimientos(id,operation_id,producto_id,producto_nombre,tipo,cantidad,stock_anterior,stock_posterior,nota,revertido,revertido_por_id) values('rec_mock_0','rec_mock_0','mock-repaired-product','Producto de prueba','entrada',2,40,42,'Recepción caja C-000001',true,'rev_mock'),('rev_mock','rev_mock','mock-repaired-product','Producto de prueba','reversion',2,42,40,'Reversión de movimiento rec_mock_0',false,null)`);
  await run("update public.cajas set ultima_recepcion_movimiento_ids=array['rec_mock_0'] where id='c1-box'");
  await run("update public.movimientos set movimiento_original_id='rec_mock_0' where id='rev_mock'");
  const repairPath=path.join(root,'scripts','fixtures','repaired-box.sql');
  const repair=fs.readFileSync(repairPath,'utf8').replace(/rollback\s*;/i,'commit;');
  try { await db.exec(repair); } catch (e) { console.error('REPAIR_FIXTURE_ERROR',e.code,e.message.split('\n')[0],e.where); throw e; }
  const repaired=await value(`select estado,items->0->>'cantidadRecibida' recibido from public.cajas where codigo='C-000001'`);
  assert.equal(repaired.estado,'preparada'); assert.equal(repaired.recibido,'0');
  const repairMovCount=(await value(`select count(*)::int n from public.movimientos where id like 'rec_%' or id like 'rev_%'`)).n;
  await db.exec(repair);
  assert.equal((await value(`select count(*)::int n from public.movimientos where id like 'rec_%' or id like 'rev_%'`)).n,repairMovCount);
  assert.equal((await value(`select cantidad from public.productos where id='mock-repaired-product'`)).cantidad,'40');
  const repairedCancel = () => run("select public.rpc_cancel_box('cancel_c1-box_1','c1-box','Cancelada desde logística')");
  const ledger = () => value('select jsonb_agg(m order by id) as entries from movimientos m');
  const preserved = await ledger();
  await run("update public.movimientos set movimiento_original_id=null where id='rev_mock'");
  await expectError(repairedCancel, /recibidas/i);
  await run("update public.movimientos set movimiento_original_id='rec_mock_0' where id='rev_mock'");
  await run('set role authenticated');
  await expectError(() => run("update public.cajas set estado='cancelada' where id='c1-box'"), /permission denied/);
  for (const internal of ['afm_checked_reversal','afm_apply_reversal']) {
    await expectError(() => run("select public."+internal+"('bad-access','rec_mock_0','','cancel')"), /permission denied/);
  }
  assert.equal((await repairedCancel()).rows[0].rpc_cancel_box.estado,'cancelada');
  assert.equal((await repairedCancel()).rows[0].rpc_cancel_box.idempotent,true);
  await run('reset role');
  assert.deepEqual(await ledger(),preserved);
  assert.equal((await value("select cantidad from public.productos where id='mock-repaired-product'")).cantidad,'40');
  assert.deepEqual(await value("select estado,ultima_recepcion_movimiento_ids ids,jsonb_array_length(historial_eventos) n from cajas where id='c1-box'"),
    {estado:'cancelada', ids:['rec_mock_0'], n:2});
  console.log('Historical cancellation PASS: rejected broken linkage, accepted compensated IDs, no ledger or stock change.');
  console.log('PGlite isolated RPC checks PASS: all 20 RPC ACLs (anon denied/authenticated granted), box payload limits/canonical fields/idempotence, cancellation, box edit/transition/print, transfer, count lifecycle, draft processing, product edit/archive rules, merge lock/order/missing-primary/idempotence, product creation, entries/exits, box prep, 50-item receipt, multi-withdrawal, reversal/reopen box, reconciliation, full rollback, invalid/negative quantity, unauthorized identity, direct-stock trigger, 100 sequential ops.');
  console.log('C-000001 exact synthetic repair PASS: box reopens, stock remains 40, movements retained, second run adds no movement.');
  console.log('LIMIT: no concurrent sessions, Supabase Auth/RLS-over-HTTP, Storage, or Realtime tested.');
} finally { await db.close(); }
