#!/usr/bin/env node
/**
 * AFM STOCK v4.0 — Prueba Real de Trigger Anti-Modificación Directa de Stock en PostgreSQL
 * Usa exclusivamente un registro aislado `TEST_TRIGGER_ONLY` y lo limpia al terminar (0 impacto en los 551 reales).
 */
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function main() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    throw new Error('Definí SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.');
  }

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const testId = `TEST_GUARD_${Date.now()}`;

  try {
    // 1. Insertar producto de prueba con stock 10
    const { error: insErr } = await admin.from('productos').insert({
      id: testId,
      codigo: 'TEST-G1',
      nombre: 'Producto Prueba Trigger',
      cantidad: 10,
      stock_minimo: 5,
    });
    assert.equal(insErr, null, `Error insertando producto de prueba: ${insErr?.message}`);

    // 2. Intentar modificar `cantidad` directamente (SIN pasar por RPC) -> DEBE SER RECHAZADO POR TRIGGER
    const { error: directErr } = await admin.from('productos').update({ cantidad: 999 }).eq('id', testId);
    assert.ok(directErr, 'FALLÓ SEGURIDAD: el trigger permitió modificar productos.cantidad directamente');
    assert.match(directErr.message, /Modificación directa de productos\.cantidad prohibida/i);
    console.log('  ✓ Trigger trg_guard_direct_stock_update bloqueó UPDATE directo de cantidad (incluso con service_role)');

    // 3. Permitir editar metadatos (ej. sector/marca) sin cambiar cantidad -> DEBE PASAR
    const { error: metaErr } = await admin.from('productos').update({ marca: 'Bosch', sector: 'sector_1' }).eq('id', testId);
    assert.equal(metaErr, null, `Error editando metadatos sin cambiar stock: ${metaErr?.message}`);
    console.log('  ✓ Edición de metadatos (marca/sector) sin alterar cantidad permitida correctamente');

    console.log('\n[Supabase Live Trigger] VERIFICACIÓN COMPLETADA SIN ERRORES.');
  } finally {
    await admin.from('productos').delete().eq('id', testId);
  }
}

main().catch((err) => {
  console.error('[Supabase Live Trigger] FALLÓ:', err.message);
  process.exit(1);
});
