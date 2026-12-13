// Real mobile React bundle and Supabase client. HTTP transport and Auth are
// simulated in Chromium. Every write runs on the migrated, in-memory PGlite DB.
import { chromium } from '@playwright/test';
import { build } from 'vite';
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const origin = 'https://afm.invalid';
const bundle = await build({
  logLevel: 'error', build: { write: false },
  define: {
    'import.meta.env.VITE_DATA_BACKEND': JSON.stringify('supabase'),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(origin),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify('only-local-fixtures'),
  },
});
const assets = new Map(bundle.output.map(entry => ['/' + entry.fileName, entry.code ?? entry.source]));
const browser = await chromium.launch();
const db = new PGlite();
const query = async (sql, params = []) => (await db.query(sql, params)).rows;
const errors = [];
const calls = [];
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create schema storage;
    create function auth.jwt() returns jsonb language sql stable as $$
      select '{"email":"ferreteriacarnevale@gmail.com"}'::jsonb $$;
    create table storage.buckets(id text primary key,name text,public boolean);
    create table storage.objects(id bigint generated always as identity primary key,bucket_id text);`);
  for (const file of fs.readdirSync('supabase/migrations').filter(f => f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync('supabase/migrations/' + file, 'utf8')
      .replace(/create extension if not exists pgcrypto;/ig, '')
      .replace(/alter publication supabase_realtime add table[\s\S]*?public\.deposito_config;/ig, ''));
  }
  const boxes = {};
  for (const id of ['Pendiente', 'Cancelar', 'Comun']) {
    await query("select rpc_create_product_with_stock($1,$2,$2,$2,'','','',40)", ['create-ui-' + id, id]);
    if (id === 'Comun') {
      await query("select rpc_execute_stock_movement('ordinary-ui',$1,'entrada',2)", [id]);
      continue;
    }
    const [{ box }] = await query('select rpc_create_box($1::jsonb) box',
      [JSON.stringify([{ productoId: id, cantidadEsperada: 2 }])]);
    boxes[id] = box.id;
    await query('select rpc_receive_box_items($1,$2,1,$3::jsonb)', ['receipt-ui-' + id, box.id, JSON.stringify({ [id]: 2 })]);
  }

  const page = await browser.newPage({ viewport: { width: 360, height: 740 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(7000);
  page.on('pageerror', e => errors.push(e.message));
  await page.routeWebSocket('**/*', () => {});
  const tables = new Set(['productos','movimientos','cajas','traslados','retiros','conteos','borradores','deposito_config','historial_ediciones']);
  const signatures = {
    rpc_receipt_context: ['p_movimiento_id'],
    rpc_revert_box_receipt: ['p_operation_id','p_movimiento_id','p_motivo','p_box_action'],
    rpc_revert_movement: ['p_operation_id','p_movimiento_id','p_motivo'],
    rpc_cancel_box: ['p_operation_id','p_box_id','p_motivo'],
  };
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    const name = path.split('/').pop();
    try {
      if (path === '/auth/v1/token') return route.fulfill({ json: {
        access_token: 'fixture', refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600,
        user: { id: 'fixture', email: 'test@example.invalid' },
      } });
      if (path.startsWith('/rest/v1/rpc/')) {
        assert.equal(req.method(), 'POST');
        const args = req.postDataJSON();
        const keys = signatures[name];
        assert.ok(keys);
        assert.deepEqual(Object.keys(args).sort(), [...keys].sort());
        calls.push(name);
        const params = keys.map((key, i) => key + ' => $' + (i + 1)).join(',');
        const [{ result }] = await db.transaction(async tx => {
          await tx.exec('set local role authenticated');
          return (await tx.query('select public.' + name + '(' + params + ') result', keys.map(k => args[k]))).rows;
        });
        return route.fulfill({ contentType: 'application/json', body: JSON.stringify(result) });
      }
      if (path.startsWith('/rest/v1/')) {
        assert.equal(req.method(), 'GET');
        assert.ok(tables.has(name));
        const rows = await query('select * from public.' + name);
        return route.fulfill({ json: name === 'deposito_config' ? rows[0] : rows });
      }
      const body = assets.get(path === '/' ? '/index.html' : path);
      if (!body) return route.fulfill({ status: 204 });
      return route.fulfill({ body, contentType: path.endsWith('.js') ? 'application/javascript' : path.endsWith('.css') ? 'text/css' : 'text/html' });
    } catch (e) {
      errors.push(e.message);
      return route.fulfill({ status: 400, json: { message: e.message } });
    }
  });
  await page.goto(origin);
  await page.locator('input[type=email]').fill('test@example.invalid');
  await page.locator('input[type=password]').fill('isolated-test');
  await page.locator('button[type=submit]').click();
  await page.getByLabel('Más herramientas').click();
  await page.getByText('Movimientos e historial', { exact: true }).click();
  for (const [product, label, state] of [
    ['Pendiente','Revertir y dejar pendiente','preparada'],
    ['Cancelar','Revertir y cancelar caja','cancelada'],
    ['Comun','Confirmar reversión',null],
  ]) {
    const trigger = page.getByRole('button', { name: 'Revertir movimiento de ' + product, exact: true });
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByText(label, { exact: true }).waitFor();
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    await dialog.getByText(label, { exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
    await trigger.waitFor({ state: 'hidden' });
    const [{ stock, reversals }] = await query(`select cantidad::int stock,
      (select count(*)::int from movimientos where producto_id=$1 and tipo='reversion') reversals
      from productos where id=$1`, [product]);
    assert.deepEqual([stock, reversals], [40, 1]);
    if (state) {
      const [box] = await query('select estado,items from cajas where id=$1', [boxes[product]]);
      assert.equal(box.estado, state);
      assert.equal(box.items[0].cantidadRecibida, 0);
    }
  }
  // Reproduce the old repaired shape in the isolated DB only.
  await query("update cajas set ultima_recepcion_movimiento_ids=array['receipt-ui-Pendiente_0'] where id=$1", [boxes.Pendiente]);
  const before = await query('select * from movimientos order by id');
  await page.getByLabel('Más herramientas').click();
  await page.getByText('Traslados e historial logístico', { exact: true }).click();
  const cancel = page.getByRole('button', { name: 'Cancelar', exact: true });
  await cancel.click();
  await cancel.waitFor({ state: 'hidden' });
  assert.equal((await query('select estado from cajas where id=$1', [boxes.Pendiente]))[0].estado, 'cancelada');
  assert.deepEqual(await query('select * from movimientos order by id'), before);
  assert.equal((await query("select cantidad::int qty from productos where id='Pendiente'"))[0].qty, 40);
  assert.deepEqual(calls, ['rpc_receipt_context','rpc_revert_box_receipt','rpc_receipt_context','rpc_revert_box_receipt','rpc_receipt_context','rpc_revert_movement','rpc_cancel_box']);
  assert.deepEqual(errors, []);
  console.log('PASS mobile React → intercepted HTTP → PGlite: pending, cancel, ordinary entry. Simulated Auth and transport.');
} finally {
  if (errors.length) console.error(errors);
  await browser.close();
  await db.close();
}
