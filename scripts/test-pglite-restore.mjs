#!/usr/bin/env node
/** Restore an app-data JSON backup into isolated PGlite (not a full Supabase restore). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backupDir = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(path.join(backupDir, 'manifest.json'))) {
  throw new Error('Usage: node scripts/test-pglite-restore.mjs <backup-directory>');
}
const db = new PGlite();
const tables = ['deposito_config','contadores','productos','movimientos','historial_ediciones','borradores','cajas','traslados','retiros','conteos','archivo_historico_cuarentena'];
try {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$ SELECT '{}'::jsonb $$;
    CREATE TABLE storage.buckets(id text primary key,name text,public boolean);
    CREATE TABLE storage.objects(id bigint generated always as identity primary key,bucket_id text);`);
  const migrationsDir = path.join(root, 'supabase', 'migrations');
  for (const file of fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort()) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8')
      .replace(/create extension if not exists pgcrypto;/ig, '')
      .replace(/alter publication supabase_realtime add table[\s\S]*?public\.deposito_config;/ig, '');
    await db.exec(sql);
  }
  await db.exec(`TRUNCATE ${tables.map(t => `public.${t}`).join(', ')} CASCADE`);
  const manifest = JSON.parse(fs.readFileSync(path.join(backupDir, 'manifest.json'), 'utf8'));
  const restored = {};
  const sourceRows = {};
  for (const table of tables) {
    const rows = JSON.parse(fs.readFileSync(path.join(backupDir, `${table}.json`), 'utf8'));
    sourceRows[table] = rows;
    assert.equal(rows.length, manifest.tables[table].count, `${table} backup row count vs manifest`);
    for (const row of rows) {
      await db.query(`INSERT INTO public.${table} SELECT (jsonb_populate_record(NULL::public.${table}, $1::jsonb)).*`, [JSON.stringify(row)]);
    }
    restored[table] = Number((await db.query(`SELECT count(*)::int n FROM public.${table}`)).rows[0].n);
    assert.equal(restored[table], rows.length, `${table} restored count`);
    const restoredIds = (await db.query(`SELECT id FROM public.${table}`)).rows.map(r => r.id).sort();
    const sourceIds = rows.map(r => r.id).sort();
    assert.deepEqual(restoredIds, sourceIds, `${table} restored primary identifiers`);
  }
  const productIds = Number((await db.query('SELECT count(DISTINCT id)::int n FROM public.productos')).rows[0].n);
  const movementIds = Number((await db.query('SELECT count(DISTINCT id)::int n FROM public.movimientos')).rows[0].n);
  const stockSum = (await db.query('SELECT sum(cantidad)::numeric n FROM public.productos')).rows[0].n;
  const sourceStockSum = sourceRows.productos.reduce((sum, r) => sum + Number(r.cantidad), 0);
  const movementQtySum = (await db.query('SELECT sum(cantidad)::numeric n FROM public.movimientos')).rows[0].n;
  const sourceMovementQtySum = sourceRows.movimientos.reduce((sum, r) => sum + Number(r.cantidad), 0);
  assert.ok(Math.abs(Number(stockSum) - sourceStockSum) < 1e-8, 'restored product quantities');
  assert.ok(Math.abs(Number(movementQtySum) - sourceMovementQtySum) < 1e-8, 'restored movement quantities');
  const productRefsMissing = Number((await db.query(`SELECT count(*)::int n FROM public.movimientos m LEFT JOIN public.productos p ON p.id=m.producto_id WHERE p.id IS NULL`)).rows[0].n);
  const boxRefs = (await db.query(`SELECT codigo,estado,items FROM public.cajas WHERE codigo='C-000001'`)).rows[0] || null;
  assert.equal(productRefsMissing, 0, 'movement product references');
  assert.equal(productIds, restored.productos, 'unique product ids');
  assert.equal(movementIds, restored.movimientos, 'unique movement ids');
  console.log(JSON.stringify({ restored, productIds, movementIds, stockSum, sourceStockSum, movementQtySum, sourceMovementQtySum, productRefsMissing, box: boxRefs, limitations: ['No Supabase Auth users/sessions', 'No Storage objects or bucket metadata', 'No Realtime publication/replication state', 'No hosted roles, grants, secrets, extensions, or platform settings'] }, null, 2));
} finally {
  await db.close();
}
