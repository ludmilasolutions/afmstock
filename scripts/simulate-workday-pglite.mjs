#!/usr/bin/env node
/**
 * AFM STOCK v4.3.0 — Simulación de Jornada Laboral Real (3 empleados, ≥120 operaciones)
 * Ejecuta exclusivamente en PostgreSQL WASM (PGlite) aislado con las mismas migraciones
 * y RPCs de producción. Cero conexiones a producción.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(root, 'supabase', 'migrations');
const db = new PGlite();

const run = (sql, params = []) => db.query(sql, params);
const value = async (sql, params = []) => (await run(sql, params)).rows[0];

async function rpc(sql, params = []) {
  await run('set role authenticated');
  try {
    return (await value(`select public.${sql} as res`, params)).res;
  } finally {
    await run('reset role');
  }
}

try {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE SCHEMA storage;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
      SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
    $$;
    CREATE TABLE storage.buckets(id text primary key, name text, public boolean);
    CREATE TABLE storage.objects(id bigint generated always as identity primary key, bucket_id text);
  `);

  for (const file of fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    const sql = fs
      .readFileSync(path.join(migrationsDir, file), 'utf8')
      .replace(/create extension if not exists pgcrypto;/gi, '')
      .replace(/alter publication supabase_realtime add table[\s\S]*?public\.deposito_config;/gi, '');
    await db.exec(sql);
  }

  await run(`select set_config('request.jwt.claims', $1, false)`, [
    JSON.stringify({ email: 'ferreteriacarnevale@gmail.com' }),
  ]);

  const expectedStock = new Map();
  let totalOps = 0;
  const countsByType = {
    createProduct: 0,
    multiIncome: 0,
    singleMovement: 0,
    boxPrepare: 0,
    boxReceive: 0,
    boxCancel: 0,
    multiWithdrawal: 0,
    reversal: 0,
    idempotentRetry: 0,
  };

  // Seed 25 synthetic SKUs
  for (let i = 0; i < 25; i++) {
    const id = `sim-${i}`;
    await rpc(`rpc_create_product_with_stock($1,$2,$3,$4,$5,'Electricidad','sector_1',20,5)`, [
      `sim-create-${i}`,
      id,
      `SIM-${String(i).padStart(3, '0')}`,
      `Artículo Simulado ${i}`,
      i % 2 === 0 ? 'Candela' : 'Bosch',
    ]);
    expectedStock.set(id, 20);
    countsByType.createProduct++;
    totalOps++;
  }

  const t0 = performance.now();

  // Simulate 3 employees interleaving operations across a full workday (≥130 ops)
  for (let round = 0; round < 15; round++) {
    // Empleado 1 (Depósito): Ingreso directo múltiple de 5 artículos + reintento idempotente
    const incItems = [0, 1, 2, 3, 4].map((offset) => ({
      productoId: `sim-${(round + offset) % 25}`,
      cantidad: (offset % 3) + 1,
    }));
    const incOpId = `sim-inc-r${round}-0001`;
    const incRes = await rpc(`rpc_confirm_multi_direct_income($1, $2::jsonb, $3)`, [
      incOpId,
      JSON.stringify(incItems),
      `Remito ronda ${round}`,
    ]);
    assert.equal(incRes.idempotent, false);
    for (const item of incItems) {
      expectedStock.set(item.productoId, expectedStock.get(item.productoId) + item.cantidad);
    }
    countsByType.multiIncome++;
    totalOps++;

    // Reintento idempotente ante latencia
    const incRetry = await rpc(`rpc_confirm_multi_direct_income($1, $2::jsonb, $3)`, [
      incOpId,
      JSON.stringify(incItems),
      `Remito ronda ${round}`,
    ]);
    assert.equal(incRetry.idempotent, true);
    countsByType.idempotentRetry++;
    totalOps++;

    // Empleado 2 (Ferretería): Prepara caja de 3 productos
    const boxItems = [5, 6, 7].map((offset) => ({
      productoId: `sim-${(round + offset) % 25}`,
      cantidadEsperada: 4,
    }));
    const box = await rpc(`rpc_create_box($1::jsonb, $2, false, $3)`, [
      JSON.stringify(boxItems),
      `Caja ronda ${round}`,
      `sim-box-r${round}-0001`,
    ]);
    countsByType.boxPrepare++;
    totalOps++;

    if (round % 5 === 4) {
      // Cancelar caja sin recibir (no toca stock)
      await rpc(`rpc_cancel_box($1, $2, 'Error armado')`, [`sim-cancel-r${round}`, box.id]);
      countsByType.boxCancel++;
      totalOps++;
    } else {
      // Recepción parcial + recepción restante
      const pFirst = boxItems[0].productoId;
      await rpc(`rpc_receive_box_items($1, $2, 1, $3::jsonb, 'Parcial')`, [
        `sim-rec-a-r${round}`,
        box.id,
        JSON.stringify({ [pFirst]: 2 }),
      ]);
      expectedStock.set(pFirst, expectedStock.get(pFirst) + 2);
      countsByType.boxReceive++;
      totalOps++;

      const rest = {
        [boxItems[0].productoId]: 2,
        [boxItems[1].productoId]: 4,
        [boxItems[2].productoId]: 4,
      };
      await rpc(`rpc_receive_box_items($1, $2, 2, $3::jsonb, 'Completa')`, [
        `sim-rec-b-r${round}`,
        box.id,
        JSON.stringify(rest),
      ]);
      for (const [pid, qty] of Object.entries(rest)) {
        expectedStock.set(pid, expectedStock.get(pid) + qty);
      }
      countsByType.boxReceive++;
      totalOps++;
    }

    // Empleado 3 (Mostrador): Retiro múltiple de 3 productos
    const wdItems = [10, 11, 12].map((offset) => ({
      productoId: `sim-${(round + offset) % 25}`,
      cantidad: 2,
    }));
    await rpc(`rpc_confirm_multi_withdrawal($1, $2::jsonb, $3)`, [
      `sim-wd-r${round}-0001`,
      JSON.stringify(wdItems),
      `Mostrador ronda ${round}`,
    ]);
    for (const item of wdItems) {
      expectedStock.set(item.productoId, expectedStock.get(item.productoId) - item.cantidad);
    }
    countsByType.multiWithdrawal++;
    totalOps++;

    // Ajuste / movimiento individual + reversión ocasional
    const singleId = `sim-${(round + 15) % 25}`;
    const movOpId = `sim-mov-r${round}-0001`;
    await rpc(`rpc_execute_stock_movement($1, $2, 'entrada', 3, 'Ajuste rápido')`, [movOpId, singleId]);
    expectedStock.set(singleId, expectedStock.get(singleId) + 3);
    countsByType.singleMovement++;
    totalOps++;

    if (round % 2 === 0) {
      await rpc(`rpc_revert_movement($1, $2, 'Reversión prueba')`, [`sim-rev-r${round}-0001`, movOpId]);
      expectedStock.set(singleId, expectedStock.get(singleId) - 3);
      countsByType.reversal++;
      totalOps++;
    }
  }

  const elapsedMs = Number((performance.now() - t0).toFixed(1));

  // Verify 100% stock reconciliation against expected map + non-negative invariant
  const rows = (await run(`select id, cantidad from public.productos where id like 'sim-%' order by id`)).rows;
  assert.equal(rows.length, 25);
  for (const row of rows) {
    const actual = Number(row.cantidad);
    const expected = expectedStock.get(row.id);
    assert.ok(actual >= 0, `${row.id} has negative stock ${actual}`);
    assert.equal(actual, expected, `${row.id} expected ${expected} got ${actual}`);
  }

  const totalMovements = (await value(`select count(*)::int n from public.movimientos`)).n;
  const totalIncomes = (await value(`select count(*)::int n from public.ingresos_directos`)).n;
  const totalBoxes = (await value(`select count(*)::int n from public.cajas`)).n;
  const totalWithdrawals = (await value(`select count(*)::int n from public.retiros`)).n;

  console.log(
    JSON.stringify(
      {
        status: 'PASS',
        totalOps,
        elapsedMs,
        countsByType,
        persisted: {
          products: rows.length,
          movements: totalMovements,
          directIncomes: totalIncomes,
          boxes: totalBoxes,
          withdrawals: totalWithdrawals,
        },
      },
      null,
      2
    )
  );
} finally {
  await db.close();
}
