#!/usr/bin/env node
/**
 * AFM STOCK v4.0 — Respaldo Lógico Completo de Supabase PostgreSQL (fuera de Git) con SHA-256
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const OUT_BASE = path.resolve(process.cwd(), '..', 'stockafm-backups');
const TABLES = [
  'deposito_config',
  'contadores',
  'productos',
  'movimientos',
  'historial_ediciones',
  'borradores',
  'cajas',
  'traslados',
  'retiros',
  'conteos',
  'archivo_historico_cuarentena',
];

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

async function fetchAllRows(supabase, table) {
  const rows = [];
  const pageSize = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + pageSize - 1);
    if (error) throw new Error(`Error leyendo ${table}: ${error.message}`);
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return rows;
}

async function main() {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    throw new Error('Definí SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.');
  }
  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.join(OUT_BASE, `supabase-afm-stock-${stamp}`);
  fs.mkdirSync(outDir, { recursive: true });

  const manifest = { project: 'darxbcmazzshfyiyhnvb', timestamp: new Date().toISOString(), tables: {} };

  for (const table of TABLES) {
    const rows = await fetchAllRows(supabase, table);
    const outFile = path.join(outDir, `${table}.json`);
    fs.writeFileSync(outFile, JSON.stringify(rows, null, 2), 'utf8');
    manifest.tables[table] = { count: rows.length, sha256: sha256(outFile) };
  }

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`[Supabase Backup] Respaldo completado en ${outDir}`);
  for (const [t, info] of Object.entries(manifest.tables)) {
    if (info.count > 0) console.log(`  - ${t}: ${info.count} filas (SHA-256: ${info.sha256.slice(0, 12)}...)`);
  }
}

main().catch((err) => {
  console.error('[Supabase Backup] ERROR:', err.message);
  process.exit(1);
});
