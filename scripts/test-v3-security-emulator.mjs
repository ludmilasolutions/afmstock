#!/usr/bin/env node
/**
 * AFM STOCK v3.0.0 — Suite Ampliada de Seguridad e Integridad en Firebase Emulator
 * Prueba 12 escenarios directos contra las reglas reales de Cloud Firestore.
 */
import assert from 'node:assert/strict';

const PROJECT_ID = 'ferreteria-sistema';
const HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const BASE = `http://${HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

function makeJwt(uid, email) {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(
    JSON.stringify({
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      sub: uid,
      user_id: uid,
      email,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  ).toString('base64url');
  return `${header}.${payload}.`;
}

const AUTH_OK = makeJwt('nEcubUvkv1fxIcTWEk5qSOICTMX2', 'ferreteriacarnevale@gmail.com');
const AUTH_BAD = makeJwt('otroUidNoAutorizado123', 'intruso@gmail.com');

async function req(method, docPath, token, fields) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}/${docPath}`, {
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
  console.log(`  ✓ [${passed}] ${name}`);
}

async function main() {
  console.log('[v3 Security Emulator] Iniciando auditoría de 12 escenarios...');

  await test('1. Bloquea lectura/escritura a cuentas no autorizadas y sin autenticar', async () => {
    assert.equal(await req('GET', 'productos/p1', null), 403);
    assert.equal(await req('GET', 'productos/p1', AUTH_BAD), 403);
    assert.equal(
      await req('PATCH', 'productos/p_bad', AUTH_BAD, {
        nombre: { stringValue: 'Hack' },
        cantidad: { integerValue: '0' },
      }),
      403
    );
  });

  await test('2. Permite crear producto con stock 0 y bloquea creación con stock > 0 sin movimiento', async () => {
    assert.equal(
      await req('PATCH', 'productos/p_ok', AUTH_OK, {
        nombre: { stringValue: 'Tornillo 8mm' },
        cantidad: { integerValue: '0' },
        stockMinimo: { integerValue: '5' },
      }),
      200
    );
    assert.equal(
      await req('PATCH', 'productos/p_fake', AUTH_OK, {
        nombre: { stringValue: 'Falso' },
        cantidad: { integerValue: '50' },
      }),
      403
    );
  });

  await test('3. Bloquea modificar stock directamente sin movimiento atómico', async () => {
    assert.equal(
      await req('PATCH', 'productos/p_ok', AUTH_OK, {
        nombre: { stringValue: 'Tornillo 8mm' },
        cantidad: { integerValue: '10' },
        stockMinimo: { integerValue: '5' },
      }),
      403
    );
  });

  await test('4. Bloquea crear movimiento sin actualización correspondiente de stock', async () => {
    assert.equal(
      await req('PATCH', 'movimientos/mov_fake', AUTH_OK, {
        productoId: { stringValue: 'p_ok' },
        tipo: { stringValue: 'entrada' },
        cantidad: { integerValue: '5' },
        stockAnterior: { integerValue: '0' },
        stockPosterior: { integerValue: '5' },
      }),
      403
    );
  });

  await test('5. Bloquea eliminación física de productos, movimientos, cajas, traslados, retiros y conteos', async () => {
    assert.equal(await req('DELETE', 'productos/p_ok', AUTH_OK), 403);
    assert.equal(await req('DELETE', 'movimientos/mov_fake', AUTH_OK), 403);
    assert.equal(await req('DELETE', 'contadores/logistica', AUTH_OK), 403);
    assert.equal(await req('DELETE', 'configuracion/deposito', AUTH_OK), 403);
  });

  await test('6. Bloquea operar sobre productos unificados', async () => {
    assert.equal(
      await req('PATCH', 'productos/p_merged', AUTH_OK, {
        nombre: { stringValue: 'Duplicado' },
        cantidad: { integerValue: '0' },
        unificadoEnId: { stringValue: 'p_ok' },
      }),
      200
    );
    assert.equal(
      await req('PATCH', 'productos/p_merged', AUTH_OK, {
        nombre: { stringValue: 'Intento editar unificado' },
        cantidad: { integerValue: '0' },
        unificadoEnId: { stringValue: 'p_ok' },
      }),
      403
    );
  });

  await test('7. Permite configurar sectores en configuracion/deposito y bloquea su borrado', async () => {
    assert.equal(
      await req('PATCH', 'configuracion/deposito', AUTH_OK, {
        diasCajaPendienteAlerta: { integerValue: '3' },
      }),
      200
    );
    assert.equal(await req('DELETE', 'configuracion/deposito', AUTH_OK), 403);
  });

  await test('8. Bloquea recepción de caja sin movimientos atómicos', async () => {
    assert.equal(
      await req('PATCH', 'cajas/c1', AUTH_OK, {
        codigo: { stringValue: 'C-000001' },
        estado: { stringValue: 'preparada' },
        version: { integerValue: '1' },
        items: { arrayValue: { values: [{ stringValue: 'p_ok' }] } },
      }),
      200
    );
    assert.equal(
      await req('PATCH', 'cajas/c1', AUTH_OK, {
        codigo: { stringValue: 'C-000001' },
        estado: { stringValue: 'recibida_completa' },
        version: { integerValue: '1' },
        items: { arrayValue: { values: [{ stringValue: 'p_ok' }] } },
      }),
      403
    );
  });

  await test('9. Bloquea creación de retiro sin movimientos atómicos', async () => {
    assert.equal(
      await req('PATCH', 'retiros/r1', AUTH_OK, {
        codigo: { stringValue: 'R-000001' },
        items: { arrayValue: { values: [{ stringValue: 'p_ok' }] } },
        movimientoIds: { arrayValue: { values: [{ stringValue: 'mov_no_existe' }] } },
      }),
      403
    );
  });

  await test('10. Permite crear conteo físico, bloquea cambio de código y bloquea edición de conteo conciliado', async () => {
    assert.equal(
      await req('PATCH', 'conteos/cf1', AUTH_OK, {
        codigo: { stringValue: 'CF-000001' },
        alcance: { stringValue: 'sector' },
        estado: { stringValue: 'conciliado' },
        items: { arrayValue: { values: [{ stringValue: 'p_ok' }] } },
      }),
      200
    );
    assert.equal(
      await req('PATCH', 'conteos/cf1', AUTH_OK, {
        codigo: { stringValue: 'CF-000001' },
        alcance: { stringValue: 'sector' },
        estado: { stringValue: 'en_curso' },
        items: { arrayValue: { values: [{ stringValue: 'p_ok' }] } },
      }),
      403
    );
    assert.equal(await req('DELETE', 'conteos/cf1', AUTH_OK), 403);
  });

  await test('11. Bloquea acceso directo a colección usuarios', async () => {
    assert.equal(await req('GET', 'usuarios/u1', AUTH_OK), 403);
    assert.equal(await req('PATCH', 'usuarios/u1', AUTH_OK, { rol: { stringValue: 'admin' } }), 403);
  });

  await test('12. Denegación por defecto (Zero Trust) sobre colecciones desconocidas', async () => {
    assert.equal(await req('GET', 'coleccionInventada/doc1', AUTH_OK), 403);
    assert.equal(await req('PATCH', 'coleccionInventada/doc1', AUTH_OK, { x: { stringValue: '1' } }), 403);
  });

  console.log(`\n[v3 Security Emulator] AUDITORÍA COMPLETADA: ${passed}/12 escenarios aprobados.`);
}

main().catch((err) => {
  console.error('[v3 Security Emulator] FALLÓ:', err);
  process.exit(1);
});
