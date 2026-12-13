#!/usr/bin/env node
/**
 * AFM STOCK — Auditoría de Solo Lectura del Catálogo Real (Mega Misión 02 - Sección 8)
 * Analiza el respaldo local (sin lecturas ni escrituras en producción) para detectar:
 * posibles duplicados, códigos repetidos, categorías/marcas inconsistentes,
 * productos incompletos y productos archivables (stock === 0).
 */

import fs from 'node:fs';
import path from 'node:path';

const backupDir = process.argv[2] || 'D:/stockafm-backups/backup-ferreteria-sistema-2026-12-12';
const txt = fs.readFileSync(path.join(backupDir, 'productos.yaml'), 'utf8');
const blocks = txt.split(/^- __path__:\s*/m).slice(1);

const norm = (s) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[øØ]/g, ' ')
    .replace(/(\d+)\s*(mm|cm|m|ml|lt|l|kg|gr|g|w|v|a)\b/g, '$1$2')
    .replace(/[^a-z0-9/.\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const products = blocks.map((b) => {
  const id = b.split(/\r?\n/)[0].trim().split('/').pop();
  const get = (k) => {
    const m = b.match(new RegExp(`^\\s+${k}:\\s*(.+)$`, 'm'));
    return m ? m[1].trim().replace(/^['"]|['"]$/g, '') : '';
  };
  return {
    id,
    codigo: get('codigo'),
    nombre: get('nombre'),
    cantidad: Number(get('cantidad') || 0),
    categoria: get('categoria'),
    marca: get('marca'),
    ubicacion: get('ubicacion'),
  };
});

// 1. Códigos repetidos
const codeMap = new Map();
for (const p of products) {
  if (!p.codigo) continue;
  const k = norm(p.codigo);
  if (!codeMap.has(k)) codeMap.set(k, []);
  codeMap.get(k).push(p);
}
const duplicateCodes = [...codeMap.values()].filter((arr) => arr.length > 1);

// 2. Nombres normalizados idénticos
const nameMap = new Map();
for (const p of products) {
  const k = norm(p.nombre);
  if (!k) continue;
  if (!nameMap.has(k)) nameMap.set(k, []);
  nameMap.get(k).push(p);
}
const exactDuplicateNames = [...nameMap.values()].filter((arr) => arr.length > 1);

// 3. Categorías y marcas con variantes de escritura (mayúsculas/tildes)
const catVariants = new Map();
const brandVariants = new Map();
for (const p of products) {
  if (p.categoria) {
    const k = norm(p.categoria);
    if (!catVariants.has(k)) catVariants.set(k, new Set());
    catVariants.get(k).add(p.categoria);
  }
  if (p.marca) {
    const k = norm(p.marca);
    if (!brandVariants.has(k)) brandVariants.set(k, new Set());
    brandVariants.get(k).add(p.marca);
  }
}

const inconsistentCategories = [...catVariants.values()].filter((s) => s.size > 1).map((s) => [...s]);
const inconsistentBrands = [...brandVariants.values()].filter((s) => s.size > 1).map((s) => [...s]);
const incompleteProducts = products.filter((p) => !p.codigo || !p.categoria || !p.ubicacion);
const archivableProducts = products.filter((p) => p.cantidad === 0);

const report = {
  auditedBackup: backupDir,
  auditedAt: new Date().toISOString(),
  totalProductos: products.length,
  codigosRepetidos: duplicateCodes.length,
  gruposNombresExactosDuplicados: exactDuplicateNames.length,
  categoriasConVariantesEscritura: inconsistentCategories.length,
  marcasConVariantesEscritura: inconsistentBrands.length,
  productosConInfoIncompleta: incompleteProducts.length,
  productosArchivablesStockCero: archivableProducts.length,
  muestraCategoriasInconsistentes: inconsistentCategories.slice(0, 10),
  muestraMarcasInconsistentes: inconsistentBrands.slice(0, 10),
};

const outPath = path.join(backupDir, 'audit-catalog-duplicates-report.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify(report, null, 2));
