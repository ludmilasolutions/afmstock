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
  await run(`select public.rpc_execute_stock_movement('in1','p1','entrada',2,'test')`);
  await run(`select public.rpc_execute_stock_movement('out1','p1','salida',2,'test')`);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '40');
  await run(`select public.rpc_execute_stock_movement('in1','p1','entrada',2,'test')`);
  assert.equal((await value(`select count(*)::int n from public.movimientos where operation_id='in1'`)).n, 1);
  await expectError(() => run(`select public.rpc_execute_stock_movement('bad-out','p1','salida',999,'test')`), /Stock insuficiente/);
  await expectError(() => run(`select public.rpc_execute_stock_movement('bad-zero','p1','entrada',0,'test')`), /mayor a 0/);

  const box = (await run(`select public.rpc_create_box($1::jsonb,'fixture',false)`, [JSON.stringify([{ productoId: 'p1', productoNombre: 'Producto uno', productoCodigo: 'X1', cantidadEsperada: 2, cantidadRecibida: 0 }])])).rows[0].rpc_create_box;
  const b = typeof box === 'string' ? JSON.parse(box) : box;
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '40', 'box prep must preserve stock');
  await run(`select public.rpc_receive_box_items('recv1',$1,1,$2::jsonb,'','test')`, [b.id, JSON.stringify({ p1: 2 })]);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '42');
  await run(`select public.rpc_revert_movement('rev1','recv1_0','test','test')`);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '40');
  const boxState = await value(`select estado, items->0->>'cantidadRecibida' recibido from public.cajas where id=$1`, [b.id]);
  assert.equal(boxState.estado, 'preparada'); assert.equal(boxState.recibido, '0');

  await run(`insert into public.conteos(id,codigo,alcance,estado,fecha_inicio_ms) values('cnt1','CNT-1','general','en_curso',1)`);
  await run(`select public.rpc_reconcile_count_item('count-op','cnt1','p1',45,'test','test')`);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '45');

  await run(`select public.rpc_create_product_with_stock('op-create2','p2','X2','Producto dos','','','',5,5)`);
  await run(`select public.rpc_merge_products('merge1','p1','p2',50,'test','test')`);
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '50');
  assert.equal((await value(`select archivado,unificado_en_id from public.productos where id='p2'`)).archivado, true);

  // Atomic rollback: first item valid, second item has insufficient stock.
  await run(`select public.rpc_create_product_with_stock('op-create3','p3','X3','Producto tres','','','',1,5)`);
  const before = (await value(`select count(*)::int n from public.movimientos`)).n;
  await expectError(() => run(`select public.rpc_confirm_multi_withdrawal('wd-fail',$1::jsonb,'','test')`, [JSON.stringify([{ productoId:'p1',productoNombre:'Producto uno',productoCodigo:'X1',cantidad:1 },{ productoId:'p3',productoNombre:'Producto tres',productoCodigo:'X3',cantidad:99 }])]), /Stock insuficiente/);
  assert.equal((await value(`select count(*)::int n from public.movimientos`)).n, before, 'failed multi-withdrawal must roll back every movement');
  assert.equal((await value(`select count(*)::int n from public.retiros where operation_id='wd-fail'`)).n, 0);

  // 50-item receipt and multi-item withdrawal, still entirely synthetic.
  const fiftyItems = [];
  const fiftyQuantities = {};
  for (let i=0;i<50;i++) {
    const id=`bulk-${i}`;
    await run(`select public.rpc_create_product_with_stock($1,$2,$3,$4,'','','',10,5)`, [`mk-${i}`,id,`B${i}`,`Producto ${i}`]);
    fiftyItems.push({productoId:id,productoNombre:`Producto ${i}`,productoCodigo:`B${i}`,cantidadEsperada:2,cantidadRecibida:0});
    fiftyQuantities[id]=2;
  }
  const bigBoxRaw=(await run(`select public.rpc_create_box($1::jsonb,'50 fixture',false)`,[JSON.stringify(fiftyItems)])).rows[0].rpc_create_box;
  const bigBox=typeof bigBoxRaw==='string'?JSON.parse(bigBoxRaw):bigBoxRaw;
  await run(`select public.rpc_receive_box_items('recv-50',$1,1,$2::jsonb,'','test')`,[bigBox.id,JSON.stringify(fiftyQuantities)]);
  assert.equal((await value(`select count(*)::int n from public.movimientos where operation_id like 'recv-50_%'`)).n,50);
  const wd=(await run(`select public.rpc_confirm_multi_withdrawal('wd-ok',$1::jsonb,'','test')`,[JSON.stringify([{productoId:'bulk-0',productoNombre:'Producto 0',productoCodigo:'B0',cantidad:1},{productoId:'bulk-1',productoNombre:'Producto 1',productoCodigo:'B1',cantidad:2}])])).rows[0].rpc_confirm_multi_withdrawal;
  assert.ok(wd);

  await run(`select set_config('request.jwt.claims','{}',false)`);
  await expectError(() => run(`select public.rpc_create_box('[]'::jsonb,'',false)`), /No autorizado/);
  await run(`select set_config('request.jwt.claims',$1,false)`,[JSON.stringify({email:'ferreteriacarnevale@gmail.com'})]);
  await expectError(() => run(`update public.productos set cantidad=999 where id='p1'`), /Modificación directa/);

  // 100 sequential operations; this is not a concurrency test.
  for (let i=0;i<100;i++) {
    await run(`select public.rpc_execute_stock_movement($1,'p1','entrada',1,'sequential fixture')`, [`seq-${i}`]);
  }
  assert.equal((await value(`select cantidad from public.productos where id='p1'`)).cantidad, '150');
  const security = await value(`select prosecdef,proconfig from pg_proc where oid='public.rpc_create_box(jsonb,text,boolean)'::regprocedure`);
  assert.equal(security.prosecdef, true); assert.ok(security.proconfig.includes('search_path=""'));
  const rpcAcl=await run(`select p.proname,has_function_privilege('anon',p.oid,'execute') anon_exec,has_function_privilege('authenticated',p.oid,'execute') auth_exec from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('rpc_execute_stock_movement','rpc_create_box','rpc_revert_movement','rpc_receive_box_items','rpc_confirm_multi_withdrawal','rpc_reconcile_count_item','rpc_create_product_with_stock','rpc_merge_products') order by p.proname`);
  assert.equal(rpcAcl.rows.length,8,'expected eight public RPCs');
  for(const row of rpcAcl.rows){assert.equal(row.anon_exec,false,`${row.proname} must reject anon EXECUTE`);assert.equal(row.auth_exec,true,`${row.proname} must permit authenticated EXECUTE`)}

  // Replay the proposed C-000001 repair against a disposable exact-case fixture.
  await run(`delete from public.cajas where id=$1`,[b.id]);
  await run(`insert into public.productos(id,codigo,nombre,cantidad) values('c1-lamp','LC1','Lampara 07w calida',40)`);
  await run(`insert into public.cajas(id,codigo,estado,items) values('c1-box','C-000001','recibida_completa',$1::jsonb)`,[JSON.stringify([{productoId:'c1-lamp',productoNombre:'Lampara 07w calida',cantidadEsperada:2,cantidadRecibida:2}])]);
  await run(`insert into public.movimientos(id,operation_id,producto_id,producto_nombre,tipo,cantidad,stock_anterior,stock_posterior,nota,revertido,revertido_por_id) values('rec_1797145664169_6d19451c79c7_0','rec_1797145664169_6d19451c79c7_0','c1-lamp','Lampara 07w calida','entrada',2,40,42,'Recepción caja C-000001',true,'rev_1797145741398'),('rev_1797145741398','rev_1797145741398','c1-lamp','Lampara 07w calida','reversion',2,42,40,'Reversión de movimiento rec_1797145664169_6d19451c79c7_0',false,null)`);
  const repairPath=path.join(root,'supabase','repairs','C-000001_repair_PROPOSED.sql');
  const repair=fs.readFileSync(repairPath,'utf8').replace(/rollback\s*;/i,'commit;');
  await db.exec(repair);
  const repaired=await value(`select estado,items->0->>'cantidadRecibida' recibido from public.cajas where codigo='C-000001'`);
  assert.equal(repaired.estado,'preparada'); assert.equal(repaired.recibido,'0');
  const repairMovCount=(await value(`select count(*)::int n from public.movimientos where id like 'rec_%' or id like 'rev_%'`)).n;
  await db.exec(repair);
  assert.equal((await value(`select count(*)::int n from public.movimientos where id like 'rec_%' or id like 'rev_%'`)).n,repairMovCount);
  assert.equal((await value(`select cantidad from public.productos where id='c1-lamp'`)).cantidad,'40');
  console.log('PGlite isolated RPC checks PASS: all 8 RPC ACLs (anon denied/authenticated granted), product creation, entries/exits, box prep, 50-item receipt, multi-withdrawal, reversal/reopen box, reconciliation, merge, full rollback, idempotent retry, invalid/negative quantity, unauthorized identity, direct-stock trigger, 100 sequential ops.');
  console.log('C-000001 exact synthetic repair PASS: box reopens, stock remains 40, movements retained, second run adds no movement.');
  console.log('LIMIT: no concurrent sessions, Supabase Auth/RLS-over-HTTP, Storage, or Realtime tested.');
} finally { await db.close(); }
