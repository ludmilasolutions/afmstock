#!/usr/bin/env node
/**
 * AFM STOCK v4.0 — Migrador 1:1 desde Respaldo Local de Firestore a Supabase PostgreSQL
 *
 * Lee los archivos JSON del respaldo verificado (FUERA de Git) e inserta en lotes idempotentes
 * (ON CONFLICT DO NOTHING / upsert) preservando IDs originales, fechas y cantidades exactas.
 *
 * Uso:
 *   SUPABASE_URL=https://darxbcmazzshfyiyhnvb.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/migrate-firebase-to-supabase.mjs --backup=D:/stockafm-backups/backup-ferreteria-sistema-2026-12-12
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const backupArg = process.argv.find((a) => a.startsWith('--backup='))?.split('=')[1];
const BACKUP_DIR = backupArg || path.resolve(process.cwd(), '..', 'stockafm-backups', 'backup-ferreteria-sistema-2026-12-12');
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function unwrapValue(v) {
  if (!v || typeof v !== 'object') return v;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(unwrapValue);
  if ('mapValue' in v) {
    const out = {};
    for (const [k, val] of Object.entries(v.mapValue.fields || {})) out[k] = unwrapValue(val);
    return out;
  }
  return v;
}

function parseBackupYaml(content) {
  const docs = [];
  let current = null;
  let pendingTsKey = null;

  for (const rawLine of content.split(/\r?\n/)) {
    if (rawLine.startsWith('- __path__: ')) {
      if (current) docs.push(current);
      const docPath = rawLine.slice('- __path__: '.length).trim();
      current = { id: docPath.split('/').pop() };
      pendingTsKey = null;
      continue;
    }
    if (!current) continue;

    if (pendingTsKey && rawLine.startsWith('    value: ')) {
      current[pendingTsKey] = rawLine.slice('    value: '.length).trim().replace(/^['"]|['"]$/g, '');
      pendingTsKey = null;
      continue;
    }

    const m = rawLine.match(/^  ([a-zA-Z0-9_]+):(.*)$/);
    if (m) {
      const key = m[1];
      const valRaw = m[2].trim();
      if (valRaw === '') {
        pendingTsKey = key;
      } else {
        pendingTsKey = null;
        const unquoted = valRaw.replace(/^['"]|['"]$/g, '');
        if (valRaw === 'true') current[key] = true;
        else if (valRaw === 'false') current[key] = false;
        else if (/^-?\d+(\.\d+)?$/.test(valRaw)) current[key] = Number(valRaw);
        else current[key] = unquoted;
      }
    }
  }
  if (current) docs.push(current);
  return docs;
}

function readBackupCollection(name) {
  const yamlFile = path.join(BACKUP_DIR, `${name}.yaml`);
  if (fs.existsSync(yamlFile)) {
    return parseBackupYaml(fs.readFileSync(yamlFile, 'utf8'));
  }
  const file = path.join(BACKUP_DIR, `${name}.json`);
  if (!fs.existsSync(file)) return [];
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const docs = Array.isArray(raw) ? raw : raw.documents || [];
  return docs.map((d) => {
    const fields = {};
    for (const [k, v] of Object.entries(d.fields || {})) fields[k] = unwrapValue(v);
    return { id: d.id, createTime: d.createTime, updateTime: d.updateTime, ...fields };
  });
}

async function upsertInBatches(supabase, table, rows, batchSize = 200) {
  let total = 0;
  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    const { error } = await supabase.from(table).upsert(chunk, { onConflict: 'id' });
    if (error) throw new Error(`Error migrando ${table} (lote ${i}): ${error.message}`);
    total += chunk.length;
  }
  return total;
}

async function main() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('Definí SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en variables de entorno.');
  }
  if (!fs.existsSync(BACKUP_DIR)) {
    throw new Error(`No existe el directorio de respaldo: ${BACKUP_DIR}`);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });

  const productos = readBackupCollection('productos').map((p) => ({
    id: p.id,
    codigo: String(p.codigo || p.sku || '').trim(),
    nombre: String(p.nombre || 'Sin nombre').trim(),
    marca: String(p.marca || '').trim(),
    categoria: String(p.categoria || '').trim(),
    ubicacion: String(p.ubicacion || '').trim(),
    sector: String(p.sector || '').trim(),
    cantidad: Math.max(0, Number(p.cantidad) || 0),
    stock_minimo: Math.max(0, Number(p.stockMinimo) || 5),
    proveedor: String(p.proveedor || '').trim(),
    notas: String(p.notas || '').trim(),
    archivado: p.archivado === true,
    aliases: Array.isArray(p.aliases) ? p.aliases.map(String) : [],
    codigos_alternativos: Array.isArray(p.codigosAlternativos) ? p.codigosAlternativos.map(String) : [],
    ultimo_movimiento_id: p.ultimoMovimientoId ? String(p.ultimoMovimientoId) : null,
    created_at: p.createTime || new Date().toISOString(),
    updated_at: p.updateTime || new Date().toISOString(),
  }));

  const validTypes = new Set(['entrada', 'salida', 'creacion', 'ajuste_positivo', 'ajuste_negativo', 'reversion', 'unificacion']);
  const movimientos = readBackupCollection('movimientos')
    .filter((m) => Number(m.cantidad) > 0 && validTypes.has(m.tipo))
    .map((m) => ({
      id: m.id,
      operation_id: m.operationId ? String(m.operationId) : m.id,
      producto_id: String(m.productoId || ''),
      producto_nombre: String(m.productoNombre || 'Desconocido'),
      tipo: m.tipo,
      cantidad: Number(m.cantidad),
      stock_anterior: Math.max(0, Number(m.stockAnterior) || 0),
      stock_posterior: Math.max(0, Number(m.stockPosterior) || 0),
      nota: String(m.nota || ''),
      revertido: m.revertido === true,
      revertido_por_id: m.revertidoPorId ? String(m.revertidoPorId) : null,
      usuario: String(m.usuario || 'ferreteriacarnevale@gmail.com'),
      created_at: m.fecha || m.createTime || new Date().toISOString(),
    }));

  const borradores = readBackupCollection('borradores')
    .filter((b) => String(b.texto || '').trim().length > 0)
    .map((b) => ({
      id: b.id,
      texto: String(b.texto).trim(),
      procesado: b.procesado === true,
      created_at: b.fecha || b.createTime || new Date().toISOString(),
    }));

  console.log(`[Migración] Migrando ${productos.length} productos, ${movimientos.length} movimientos, ${borradores.length} borradores...`);
  const nProd = await upsertInBatches(supabase, 'productos', productos);
  const nMov = await upsertInBatches(supabase, 'movimientos', movimientos);
  const nBor = await upsertInBatches(supabase, 'borradores', borradores);
  console.log(`[Migración] COMPLETADA: ${nProd} productos, ${nMov} movimientos, ${nBor} borradores.`);
}

main().catch((err) => {
  console.error('[Migración] ERROR:', err.message);
  process.exit(1);
});
