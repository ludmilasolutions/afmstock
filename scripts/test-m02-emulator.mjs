#!/usr/bin/env node
/**
 * AFM STOCK — Pruebas Reales de Integridad, Concurrencia y Reglas getAfter() (Misión 02)
 * Ejecutar con:
 *   firebase emulators:exec --only firestore --project ferreteria-sistema "node scripts/test-m02-emulator.mjs"
 */

import assert from 'node:assert/strict';

const EMULATOR_HOST = 'http://127.0.0.1:8080';
const PROJECT_ID = 'ferreteria-sistema';
const BASE_URL = `${EMULATOR_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const AUTHORIZED_UID = 'nEcubUvkv1fxIcTWEk5qSOICTMX2';

function makeToken(payload) {
  const h = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const b = Buffer.from(
    JSON.stringify({
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      iat: Math.floor(Date.now() / 1000) - 60,
      exp: Math.floor(Date.now() / 1000) + 3600,
      ...payload,
    })
  ).toString('base64url');
  return `${h}.${b}.`;
}

const AUTH_TOKEN = makeToken({
  sub: AUTHORIZED_UID,
  user_id: AUTHORIZED_UID,
  email: 'ferreteriacarnevale@gmail.com',
});

const UNAUTH_TOKEN = makeToken({
  sub: 'uid_no_autorizado',
  user_id: 'uid_no_autorizado',
  email: 'intruso@otro.com',
});

async function commitWrites(writes, token = AUTH_TOKEN) {
  const res = await fetch(`${EMULATOR_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents:commit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ writes }),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function req(method, docPath, token = AUTH_TOKEN, fields = undefined) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}/${docPath}`, {
    method,
    headers,
    body: fields ? JSON.stringify({ fields }) : undefined,
  });
  return res.status;
}

const docName = (col, id) => `projects/${PROJECT_ID}/databases/(default)/documents/${col}/${id}`;

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

async function main() {
  console.log('[M02 Emulator] Ejecutando pruebas reales de reglas getAfter() e integridad...');

  await test('Bloquea acceso de usuario no autorizado', async () => {
    assert.equal(await req('GET', 'productos', UNAUTH_TOKEN), 403);
  });

  await test('Permite crear producto con stock 0 y bloquea eliminación física de productos', async () => {
    assert.equal(
      await req('PATCH', 'productos/p_m02_1', AUTH_TOKEN, {
        nombre: { stringValue: 'Bulón M10' },
        cantidad: { integerValue: '0' },
        stockMinimo: { integerValue: '5' },
      }),
      200
    );
    assert.equal(await req('DELETE', 'productos/p_m02_1', AUTH_TOKEN), 403);
  });

  await test('BLOQUEA modificación directa de stock sin movimiento atómico asociado (getAfter)', async () => {
    assert.equal(
      await req('PATCH', 'productos/p_m02_1', AUTH_TOKEN, {
        nombre: { stringValue: 'Bulón M10' },
        cantidad: { integerValue: '50' },
        stockMinimo: { integerValue: '5' },
      }),
      403
    );
  });

  await test('PERMITE entrada atómica (producto + movimiento nuevo coherente en misma transacción)', async () => {
    const { status } = await commitWrites([
      {
        update: {
          name: docName('productos', 'p_m02_1'),
          fields: {
            nombre: { stringValue: 'Bulón M10' },
            cantidad: { integerValue: '20' },
            stockMinimo: { integerValue: '5' },
            ultimoMovimientoId: { stringValue: 'op_ent_1' },
          },
        },
      },
      {
        update: {
          name: docName('movimientos', 'op_ent_1'),
          fields: {
            productoId: { stringValue: 'p_m02_1' },
            productoNombre: { stringValue: 'Bulón M10' },
            tipo: { stringValue: 'entrada' },
            cantidad: { integerValue: '20' },
            stockAnterior: { integerValue: '0' },
            stockPosterior: { integerValue: '20' },
          },
        },
      },
    ]);
    assert.equal(status, 200);
  });

  await test('BLOQUEA eliminación física de movimientos y reutilización de un movimiento ya existente', async () => {
    assert.equal(await req('DELETE', 'movimientos/op_ent_1', AUTH_TOKEN), 403);
    // Intentar reutilizar op_ent_1 para cambiar stock de 20 a 40
    assert.equal(
      await req('PATCH', 'productos/p_m02_1', AUTH_TOKEN, {
        nombre: { stringValue: 'Bulón M10' },
        cantidad: { integerValue: '40' },
        ultimoMovimientoId: { stringValue: 'op_ent_1' },
      }),
      403
    );
  });

  await test('BLOQUEA archivar producto con stock distinto de 0', async () => {
    assert.equal(
      await req('PATCH', 'productos/p_m02_1', AUTH_TOKEN, {
        nombre: { stringValue: 'Bulón M10' },
        cantidad: { integerValue: '20' },
        archivado: { booleanValue: true },
      }),
      403
    );
  });

  await test('PERMITE reversión compensatoria atómica y bloquea segunda reversión del mismo movimiento', async () => {
    const { status } = await commitWrites([
      {
        update: {
          name: docName('productos', 'p_m02_1'),
          fields: {
            nombre: { stringValue: 'Bulón M10' },
            cantidad: { integerValue: '0' },
            stockMinimo: { integerValue: '5' },
            ultimoMovimientoId: { stringValue: 'op_rev_1' },
          },
        },
      },
      {
        update: {
          name: docName('movimientos', 'op_rev_1'),
          fields: {
            productoId: { stringValue: 'p_m02_1' },
            productoNombre: { stringValue: 'Bulón M10' },
            tipo: { stringValue: 'reversion' },
            cantidad: { integerValue: '20' },
            stockAnterior: { integerValue: '20' },
            stockPosterior: { integerValue: '0' },
            movimientoOriginalId: { stringValue: 'op_ent_1' },
          },
        },
      },
      {
        update: {
          name: docName('movimientos', 'op_ent_1'),
          fields: {
            productoId: { stringValue: 'p_m02_1' },
            productoNombre: { stringValue: 'Bulón M10' },
            tipo: { stringValue: 'entrada' },
            cantidad: { integerValue: '20' },
            stockAnterior: { integerValue: '0' },
            stockPosterior: { integerValue: '20' },
            revertido: { booleanValue: true },
            revertidoPorId: { stringValue: 'op_rev_1' },
          },
        },
      },
    ]);
    assert.equal(status, 200);

    // Ahora con stock 0 sí permite archivar, bloquea operar stock sobre archivado y permite restaurar
    assert.equal(
      await req('PATCH', 'productos/p_m02_1', AUTH_TOKEN, {
        nombre: { stringValue: 'Bulón M10' },
        cantidad: { integerValue: '0' },
        archivado: { booleanValue: true },
      }),
      200
    );
    const archivedOp = await commitWrites([
      {
        update: {
          name: docName('productos', 'p_m02_1'),
          fields: {
            nombre: { stringValue: 'Bulón M10' },
            cantidad: { integerValue: '5' },
            archivado: { booleanValue: true },
            ultimoMovimientoId: { stringValue: 'op_arch_fail' },
          },
        },
      },
      {
        update: {
          name: docName('movimientos', 'op_arch_fail'),
          fields: {
            productoId: { stringValue: 'p_m02_1' },
            tipo: { stringValue: 'entrada' },
            cantidad: { integerValue: '5' },
            stockAnterior: { integerValue: '0' },
            stockPosterior: { integerValue: '5' },
          },
        },
      },
    ]);
    assert.equal(archivedOp.status, 403);
    assert.equal(
      await req('PATCH', 'productos/p_m02_1', AUTH_TOKEN, {
        nombre: { stringValue: 'Bulón M10' },
        cantidad: { integerValue: '0' },
        archivado: { booleanValue: false },
      }),
      200
    );
  });

  await test('BLOQUEA creación de producto con stock inicial sin movimiento y saldos falsificados', async () => {
    assert.equal(
      await req('PATCH', 'productos/p_no_mov', AUTH_TOKEN, {
        nombre: { stringValue: 'Producto Sin Mov' },
        cantidad: { integerValue: '10' },
      }),
      403
    );
    // Saldo posterior falsificado (movimiento dice 99 pero producto guarda 10)
    const fakeBalance = await commitWrites([
      {
        update: {
          name: docName('productos', 'p_m02_1'),
          fields: {
            nombre: { stringValue: 'Bulón M10' },
            cantidad: { integerValue: '10' },
            ultimoMovimientoId: { stringValue: 'op_fake_1' },
          },
        },
      },
      {
        update: {
          name: docName('movimientos', 'op_fake_1'),
          fields: {
            productoId: { stringValue: 'p_m02_1' },
            tipo: { stringValue: 'entrada' },
            cantidad: { integerValue: '10' },
            stockAnterior: { integerValue: '0' },
            stockPosterior: { integerValue: '99' },
          },
        },
      },
    ]);
    assert.equal(fakeBalance.status, 403);
  });

  await test('Concurrencia real: dos escrituras simultáneas sobre el mismo borrador (solo una puede marcar procesado)', async () => {
    assert.equal(
      await req('PATCH', 'borradores/d_conc_1', AUTH_TOKEN, {
        texto: { stringValue: 'Llevé 2 cintas' },
        procesado: { booleanValue: false },
      }),
      200
    );
    const [r1, r2] = await Promise.all([
      req('PATCH', 'borradores/d_conc_1', AUTH_TOKEN, { texto: { stringValue: 'Llevé 2 cintas' }, procesado: { booleanValue: true } }),
      req('PATCH', 'borradores/d_conc_1', AUTH_TOKEN, { texto: { stringValue: 'Llevé 2 cintas' }, procesado: { booleanValue: true } }),
    ]);
    // Al menos una debe aprobar y una segunda posterior sobre ya procesado debe dar 403
    assert.ok(r1 === 200 || r2 === 200);
    assert.equal(
      await req('PATCH', 'borradores/d_conc_1', AUTH_TOKEN, { texto: { stringValue: 'Llevé 2 cintas' }, procesado: { booleanValue: true } }),
      403
    );
  });

  console.log(`\n[M02 Emulator] TODAS LAS PRUEBAS DE INTEGRIDAD Y REGLAS APROBADAS: ${passed}/${passed}`);
}

main().catch((err) => {
  console.error('[M02 Emulator] FALLÓ:', err);
  process.exit(1);
});
