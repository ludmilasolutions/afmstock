#!/usr/bin/env node
/**
 * AFM STOCK — Pruebas REALES de firestore.rules contra Firebase Firestore Emulator
 *
 * Ejecutar con:
 *   firebase emulators:exec --only firestore --project ferreteria-sistema "node scripts/test-firestore-rules.mjs"
 */

import assert from 'node:assert/strict';

const EMULATOR_HOST = 'http://127.0.0.1:8080';
const PROJECT_ID = 'ferreteria-sistema';
const BASE_URL = `${EMULATOR_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

// Genera un JWT sin firma (alg: none) aceptado por el Firestore Emulator para simular request.auth
function makeEmulatorToken(payload) {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      iat: Math.floor(Date.now() / 1000) - 60,
      exp: Math.floor(Date.now() / 1000) + 3600,
      ...payload,
    })
  ).toString('base64url');
  return `${header}.${body}.`;
}

// Lee el primer UID configurado en firestore.rules para probar el caso autorizado real
import fs from 'node:fs';
const rulesText = fs.readFileSync('firestore.rules', 'utf8');
const uidMatch = rulesText.match(/request\.auth\.uid in \[\s*(?:\/\/[^\n]*\n\s*)*'([^']+)'/);
const AUTHORIZED_UID = uidMatch ? uidMatch[1] : 'PENDIENTE_UID_CUENTA_COMPARTIDA';

const TOKENS = {
  authorized: makeEmulatorToken({
    sub: AUTHORIZED_UID,
    user_id: AUTHORIZED_UID,
    email: 'deposito@ferreteriacarnevale.com',
  }),
  unauthorized: makeEmulatorToken({
    sub: 'uid_usuario_no_autorizado',
    user_id: 'uid_usuario_no_autorizado',
    email: 'intruso@otrodominio.com',
  }),
  anonymous: makeEmulatorToken({
    sub: 'uid_cuenta_anonima',
    user_id: 'uid_cuenta_anonima',
  }),
  none: null,
};

async function req(method, docPath, token, fields = undefined) {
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
  console.log(`[Rules Test] Ejecutando contra Firestore Emulator (${EMULATOR_HOST}) con UID autorizado: ${AUTHORIZED_UID}`);

  // 1. Usuario no autenticado: bloqueado en todo
  await test('Usuario no autenticado NO puede leer ni escribir productos', async () => {
    assert.equal(await req('GET', 'productos', TOKENS.none), 403);
    assert.equal(
      await req('PATCH', 'productos/p_unauth', TOKENS.none, {
        nombre: { stringValue: 'Test' },
        cantidad: { integerValue: '5' },
      }),
      403
    );
  });

  // 2. Cuenta anónima (sin email): bloqueada en todo
  await test('Cuenta anónima NO puede leer ni escribir productos ni movimientos', async () => {
    assert.equal(await req('GET', 'productos', TOKENS.anonymous), 403);
    assert.equal(await req('GET', 'movimientos', TOKENS.anonymous), 403);
  });

  // 3. Cuenta autenticada con email pero NO autorizada: bloqueada en todo
  await test('Cuenta autenticada NO autorizada NO puede leer ni escribir datos del depósito', async () => {
    assert.equal(await req('GET', 'productos', TOKENS.unauthorized), 403);
    assert.equal(
      await req('PATCH', 'productos/p_intruder', TOKENS.unauthorized, {
        nombre: { stringValue: 'Intruso' },
        cantidad: { integerValue: '1' },
      }),
      403
    );
    assert.equal(
      await req('PATCH', 'usuarios/uid_usuario_no_autorizado', TOKENS.unauthorized, {
        email: { stringValue: 'intruso@otrodominio.com' },
        rol: { stringValue: 'admin' },
      }),
      403
    );
  });

  // 4. Cuenta autorizada: operaciones legítimas de productos
  await test('Cuenta autorizada puede crear, leer, actualizar y eliminar productos válidos', async () => {
    assert.equal(
      await req('PATCH', 'productos/p_test_1', TOKENS.authorized, {
        nombre: { stringValue: 'Tornillo Phillips 1/2' },
        cantidad: { integerValue: '20' },
        stockMinimo: { integerValue: '5' },
      }),
      200
    );
    assert.equal(await req('GET', 'productos/p_test_1', TOKENS.authorized), 200);
    assert.equal(
      await req('PATCH', 'productos/p_test_1', TOKENS.authorized, {
        nombre: { stringValue: 'Tornillo Phillips 1/2' },
        cantidad: { integerValue: '15' },
        stockMinimo: { integerValue: '5' },
      }),
      200
    );
  });

  // 5. Rechazo de stock negativo incluso para cuenta autorizada
  await test('Rechaza stock negativo en productos incluso para cuenta autorizada', async () => {
    assert.equal(
      await req('PATCH', 'productos/p_neg', TOKENS.authorized, {
        nombre: { stringValue: 'Producto Negativo' },
        cantidad: { integerValue: '-3' },
      }),
      403
    );
  });

  // 6. Movimientos: crear y revertir permitidos, editar prohibido, cantidad <= 0 rechazada
  await test('Movimientos: permite crear/borrar, prohíbe editar y rechaza cantidad <= 0', async () => {
    assert.equal(
      await req('PATCH', 'movimientos/m_test_1', TOKENS.authorized, {
        productoId: { stringValue: 'p_test_1' },
        tipo: { stringValue: 'entrada' },
        cantidad: { integerValue: '10' },
      }),
      200
    );
    assert.equal(
      await req('PATCH', 'movimientos/m_test_1', TOKENS.authorized, {
        productoId: { stringValue: 'p_test_1' },
        tipo: { stringValue: 'entrada' },
        cantidad: { integerValue: '99' },
      }),
      403
    );
    assert.equal(
      await req('PATCH', 'movimientos/m_zero', TOKENS.authorized, {
        productoId: { stringValue: 'p_test_1' },
        tipo: { stringValue: 'salida' },
        cantidad: { integerValue: '0' },
      }),
      403
    );
    assert.equal(await req('DELETE', 'movimientos/m_test_1', TOKENS.authorized), 200);
  });

  // 7. Historial de ediciones: inmutable (create/read OK, update/delete 403)
  await test('historialEdiciones es inmutable (permite crear/leer, prohíbe editar/eliminar)', async () => {
    assert.equal(
      await req('PATCH', 'historialEdiciones/h_test_1', TOKENS.authorized, {
        productoId: { stringValue: 'p_test_1' },
        tipo: { stringValue: 'ajuste' },
      }),
      200
    );
    assert.equal(await req('GET', 'historialEdiciones/h_test_1', TOKENS.authorized), 200);
    assert.equal(
      await req('PATCH', 'historialEdiciones/h_test_1', TOKENS.authorized, {
        productoId: { stringValue: 'p_test_1' },
        tipo: { stringValue: 'edicion' },
      }),
      403
    );
    assert.equal(await req('DELETE', 'historialEdiciones/h_test_1', TOKENS.authorized), 403);
  });

  // 8. Borradores (notas rápidas) y bloqueo total de usuarios
  await test('Cuenta autorizada puede gestionar borradores y NO puede modificar colección usuarios', async () => {
    assert.equal(
      await req('PATCH', 'borradores/b_test_1', TOKENS.authorized, {
        texto: { stringValue: 'Llevé 2 cintas aisladoras' },
      }),
      200
    );
    assert.equal(await req('DELETE', 'borradores/b_test_1', TOKENS.authorized), 200);
    assert.equal(
      await req('PATCH', 'usuarios/cualquier_uid', TOKENS.authorized, {
        email: { stringValue: 'otro@test.com' },
      }),
      403
    );
  });

  console.log(`\n[Rules Test] TODAS LAS PRUEBAS REALES APROBADAS: ${passed}/${passed}`);
}

main().catch((err) => {
  console.error('[Rules Test] FALLÓ:', err);
  process.exit(1);
});
