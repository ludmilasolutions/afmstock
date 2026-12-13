#!/usr/bin/env node
/**
 * AFM STOCK v4.0 — Verificación Real de Seguridad RLS y RPCs en Vivo contra Supabase PostgreSQL
 * Usa exclusivamente la clave pública `anon` (sin privilegios de administrador).
 */
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

async function main() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Definí SUPABASE_URL y SUPABASE_ANON_KEY.');
  }

  const anon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } });

  console.log('[Supabase Live Security] Verificando RLS Zero Trust y revocación de RPCs como anon...');

  // 1. Lectura anónima bloqueada (0 filas visibles en todas las tablas protegidas)
  for (const table of ['productos', 'movimientos', 'historial_ediciones', 'archivo_historico_cuarentena', 'cajas', 'retiros', 'conteos']) {
    const { data, error } = await anon.from(table).select('id').limit(5);
    assert.equal(error, null, `Error inesperado leyendo ${table}: ${error?.message}`);
    assert.equal((data || []).length, 0, `RLS FALLÓ: anon pudo leer filas de ${table}`);
    console.log(`  ✓ RLS OK en ${table}: 0 filas visibles sin autenticación`);
  }

  // 2. Escritura directa anónima bloqueada
  const { error: insErr } = await anon.from('productos').insert({ id: 'hack_anon', nombre: 'Hack', cantidad: 10 });
  assert.ok(insErr, 'RLS FALLÓ: anon pudo insertar en productos');
  console.log('  ✓ Escritura anónima en productos bloqueada por RLS');

  // 3. RPCs protegidas (REVOKE ALL FROM PUBLIC)
  const { error: rpcErr1 } = await anon.rpc('rpc_execute_stock_movement', {
    p_operation_id: 'hack_1',
    p_producto_id: 'p1',
    p_tipo: 'entrada',
    p_cantidad: 5,
  });
  assert.ok(rpcErr1, 'SEGURIDAD FALLÓ: anon pudo ejecutar rpc_execute_stock_movement');
  console.log('  ✓ rpc_execute_stock_movement bloqueada para anon');

  const { error: rpcErr2 } = await anon.rpc('rpc_create_box', { p_items: [{ productoId: 'p1', cantidadEsperada: 1 }] });
  assert.ok(rpcErr2, 'SEGURIDAD FALLÓ: anon pudo ejecutar rpc_create_box');
  console.log('  ✓ rpc_create_box bloqueada para anon');

  console.log('\n[Supabase Live Security] TODAS LAS VERIFICACIONES DE SEGURIDAD APROBADAS.');
}

main().catch((err) => {
  console.error('[Supabase Live Security] FALLÓ:', err.message);
  process.exit(1);
});
