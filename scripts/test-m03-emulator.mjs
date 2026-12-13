#!/usr/bin/env node
/**
 * AFM STOCK — Pruebas Reales de Logística en Firestore Emulator (Mega Misión 03)
 * Ejecutar con:
 *   firebase emulators:exec --only firestore --project ferreteria-sistema "node scripts/test-m03-emulator.mjs"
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

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

async function main() {
  console.log('[M03 Emulator] Ejecutando pruebas reales de colecciones logísticas...');

  await test('Permite contador transaccional y bloquea su eliminación', async () => {
    assert.equal(
      await req('PATCH', 'contadores/logistica', AUTH_TOKEN, {
        cajaSeq: { integerValue: '1' },
        trasladoSeq: { integerValue: '0' },
        retiroSeq: { integerValue: '0' },
      }),
      200
    );
    assert.equal(await req('DELETE', 'contadores/logistica', AUTH_TOKEN), 403);
  });

  await test('Permite crear/editar caja, bloquea cambio de código y bloquea eliminación física', async () => {
    assert.equal(
      await req('PATCH', 'cajas/caja_1', AUTH_TOKEN, {
        codigo: { stringValue: 'C-000001' },
        estado: { stringValue: 'preparada' },
        version: { integerValue: '1' },
        items: {
          arrayValue: {
            values: [
              {
                mapValue: {
                  fields: {
                    productoId: { stringValue: 'p1' },
                    cantidadEsperada: { integerValue: '10' },
                    cantidadRecibida: { integerValue: '0' },
                  },
                },
              },
            ],
          },
        },
      }),
      200
    );
    // Bloquea cambiar código
    assert.equal(
      await req('PATCH', 'cajas/caja_1', AUTH_TOKEN, {
        codigo: { stringValue: 'C-999999' },
        estado: { stringValue: 'preparada' },
        version: { integerValue: '2' },
        items: { arrayValue: { values: [] } },
      }),
      403
    );
    // Bloquea borrado físico
    assert.equal(await req('DELETE', 'cajas/caja_1', AUTH_TOKEN), 403);
  });

  await test('Permite crear traslado y rechaza recepción/retiro sin movimientos atómicos', async () => {
    assert.equal(
      await req('PATCH', 'traslados/t_1', AUTH_TOKEN, {
        codigo: { stringValue: 'T-000001' },
        estado: { stringValue: 'en_traslado' },
        cajaIds: { arrayValue: { values: [{ stringValue: 'caja_1' }] } },
      }),
      200
    );
    assert.equal(await req('DELETE', 'traslados/t_1', AUTH_TOKEN), 403);

    // Recepción directa de caja sin movimiento atómico -> RECHAZADA (403)
    assert.equal(
      await req('PATCH', 'cajas/caja_1', AUTH_TOKEN, {
        codigo: { stringValue: 'C-000001' },
        estado: { stringValue: 'recibida_completa' },
        version: { integerValue: '2' },
        items: { arrayValue: { values: [{ mapValue: { fields: { productoId: { stringValue: 'p1' } } } }] } },
      }),
      403
    );

    // Retiro directo sin movimiento atómico -> RECHAZADO (403)
    assert.equal(
      await req('PATCH', 'retiros/r_1', AUTH_TOKEN, {
        codigo: { stringValue: 'R-000001' },
        items: { arrayValue: { values: [{ stringValue: 'p1' }] } },
        movimientoIds: { arrayValue: { values: [{ stringValue: 'mov_inexistente' }] } },
      }),
      403
    );
  });

  console.log(`\n[M03 Emulator] TODAS LAS PRUEBAS LOGÍSTICAS APROBADAS: ${passed}/${passed}`);
}

main().catch((err) => {
  console.error('[M03 Emulator] FALLÓ:', err);
  process.exit(1);
});
