#!/usr/bin/env node
/**
 * AFM STOCK v4.0 — Auditoría Real de Solo Lectura sobre Producción + Verificación de Contratos SQL
 * NO modifica ningún dato real.
 */
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SRK = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function main() {
  if (!SUPABASE_URL || !SRK) throw new Error('Faltan SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY');
  const s = createClient(SUPABASE_URL, SRK, { auth: { persistSession: false } });

  console.log('=== 1. INSPECCIÓN SOLO LECTURA DE CAJA REAL C-000001 ===');
  const { data: boxes, error: bErr } = await s.from('cajas').select('*').eq('codigo', 'C-000001');
  assert.equal(bErr, null, bErr?.message);
  console.log('Cajas encontradas:', boxes?.length || 0);
  if (boxes && boxes[0]) {
    console.log('  id:', boxes[0].id, '| estado:', boxes[0].estado, '| version:', boxes[0].version, '| items:', boxes[0].items?.length);
    console.log('  sample item keys:', boxes[0].items?.[0] ? Object.keys(boxes[0].items[0]) : 'ninguno');
  }

  const { data: movsBox } = await s.from('movimientos').select('id,tipo,cantidad,nota').ilike('nota', '%C-000001%');
  console.log('  Movimientos asociados a C-000001:', movsBox?.length || 0);

  console.log('\n=== 2. INTEGRIDAD DE STOCK REAL ===');
  const { count: totalProd } = await s.from('productos').select('id', { count: 'exact', head: true });
  const { count: negProd } = await s.from('productos').select('id', { count: 'exact', head: true }).lt('cantidad', 0);
  const { count: zeroProd } = await s.from('productos').select('id', { count: 'exact', head: true }).eq('cantidad', 0);
  const { count: totalMovs } = await s.from('movimientos').select('id', { count: 'exact', head: true });
  const { count: totalQuar } = await s.from('archivo_historico_cuarentena').select('id', { count: 'exact', head: true });

  console.log(`  Productos totales: ${totalProd} | Stock negativo: ${negProd} | Sin stock: ${zeroProd}`);
  console.log(`  Movimientos válidos: ${totalMovs} | Cuarentena histórica: ${totalQuar}`);
  assert.equal(negProd, 0, 'EXISTE STOCK NEGATIVO EN PRODUCCIÓN');

  console.log('\n=== 3. VERIFICACIÓN DE CUENTA ÚNICA EN SUPABASE AUTH ===');
  const { data: usersData, error: uErr } = await s.auth.admin.listUsers();
  assert.equal(uErr, null, uErr?.message);
  const emails = (usersData?.users || []).map((u) => u.email);
  console.log('  Usuarios en Supabase Auth:', emails);
  assert.ok(emails.includes('ferreteriacarnevale@gmail.com'), 'Falta cuenta ferreteriacarnevale@gmail.com');

  console.log('\n[QA Postgres Audit] INSPECCIÓN COMPLETADA SIN ERRORES.');
}

main().catch((err) => {
  console.error('[QA Postgres Audit] FALLÓ:', err.message);
  process.exit(1);
});
