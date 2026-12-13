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
  const rpcAcl=await run(`select p.proname,has_function_privilege('anon',p.oid,'execute') anon_exec,has_function_privilege('authenticated',p.oid,'execute') auth_exec from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('rpc_execute_stock_movement','rpc_create_box','rpc_revert_movement','rpc_receive_box_items','rpc_confirm_multi_withdrawal','rpc_reconcile_count_item','rpc_create_product_with_stock','rpc_merge_products','rpc_cancel_box','rpc_create_transfer','rpc_create_count_session','rpc_save_count_progress','rpc_process_draft_to_stock','rpc_update_product_metadata','rpc_set_product_archived','rpc_update_box','rpc_transition_box','rpc_record_box_print') order by p.proname`);
  assert.equal(rpcAcl.rows.length,18,'expected eight original RPCs and ten transactional workflow/security RPCs');
  for(const row of rpcAcl.rows){assert.equal(row.anon_exec,false,`${row.proname} must reject anon EXECUTE`);assert.equal(row.auth_exec,true,`${row.proname} must permit authenticated EXECUTE`)}

  // Replay the proposed C-000001 repair against a disposable exact-case fixture.
  await run(`delete from public.cajas`);
  await run(`insert into public.productos(id,codigo,nombre,cantidad) values('zs3zdHaKRAtNgSUWiM7P','LC1','Lampara 07w calida',40)`);
  await run(`insert into public.cajas(id,codigo,estado,items) values('c1-box','C-000001','recibida_completa',$1::jsonb)`,[JSON.stringify([{productoId:'zs3zdHaKRAtNgSUWiM7P',productoNombre:'Lampara 07w calida',cantidadEsperada:2,cantidadRecibida:2}])]);
  await run(`insert into public.movimientos(id,operation_id,producto_id,producto_nombre,tipo,cantidad,stock_anterior,stock_posterior,nota,revertido,revertido_por_id) values('rec_1797145664169_6d19451c79c7_0','rec_1797145664169_6d19451c79c7_0','zs3zdHaKRAtNgSUWiM7P','Lampara 07w calida','entrada',2,40,42,'Recepción caja C-000001',true,'rev_1797145741398'),('rev_1797145741398','rev_1797145741398','zs3zdHaKRAtNgSUWiM7P','Lampara 07w calida','reversion',2,42,40,'Reversión de movimiento rec_1797145664169_6d19451c79c7_0',false,null)`);
  const repairPath=path.join(root,'supabase','repairs','C-000001_repair_PROPOSED.sql');
  const repair=fs.readFileSync(repairPath,'utf8').replace(/rollback\s*;/i,'commit;');
  try { await db.exec(repair); } catch (e) { console.error('REPAIR_FIXTURE_ERROR',e.code,e.message.split('\n')[0],e.where); throw e; }
  const repaired=await value(`select estado,items->0->>'cantidadRecibida' recibido from public.cajas where codigo='C-000001'`);
  assert.equal(repaired.estado,'preparada'); assert.equal(repaired.recibido,'0');
  const repairMovCount=(await value(`select count(*)::int n from public.movimientos where id like 'rec_%' or id like 'rev_%'`)).n;
  await db.exec(repair);
  assert.equal((await value(`select count(*)::int n from public.movimientos where id like 'rec_%' or id like 'rev_%'`)).n,repairMovCount);
  assert.equal((await value(`select cantidad from public.productos where id='zs3zdHaKRAtNgSUWiM7P'`)).cantidad,'40');
  console.log('PGlite isolated RPC checks PASS: all 18 RPC ACLs (anon denied/authenticated granted), box payload limits/canonical fields/idempotence, cancellation, box edit/transition/print, transfer, count lifecycle, draft processing, product edit/archive rules, merge lock/order/missing-primary/idempotence, product creation, entries/exits, box prep, 50-item receipt, multi-withdrawal, reversal/reopen box, reconciliation, full rollback, invalid/negative quantity, unauthorized identity, direct-stock trigger, 100 sequential ops.');
  console.log('C-000001 exact synthetic repair PASS: box reopens, stock remains 40, movements retained, second run adds no movement.');
  console.log('LIMIT: no concurrent sessions, Supabase Auth/RLS-over-HTTP, Storage, or Realtime tested.');
} finally { await db.close(); }
