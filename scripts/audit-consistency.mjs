#!/usr/bin/env node
/**
 * AFM STOCK — Auditoría de Consistencia de Solo Lectura (Misión 02 - Fase J)
 *
 * Analiza un respaldo local de Firestore (sin realizar lecturas ni escrituras en producción)
 * y clasifica hallazgos en: inconsistencia confirmada, anomalía potencial, información histórica
 * insuficiente o registro válido.
 */

import fs from 'node:fs';
import path from 'node:path';

const backupDir = process.argv[2] || 'D:/stockafm-backups/backup-ferreteria-sistema-2026-12-12';

function parseYamlDocs(filePath) {
  const txt = fs.readFileSync(filePath, 'utf8');
  const blocks = txt.split(/^- __path__:\s*/m).slice(1);
  return blocks.map((b) => {
    const firstLine = b.split(/\r?\n/)[0].trim();
    const id = firstLine.split('/').pop();
    const getField = (name) => {
      const m = b.match(new RegExp(`^\\s+${name}:\\s*(.+)$`, 'm'));
      return m ? m[1].trim().replace(/^['"]|['"]$/g, '') : undefined;
    };
    return {
      id,
      nombre: getField('nombre'),
      codigo: getField('codigo'),
      cantidad: getField('cantidad') !== undefined ? Number(getField('cantidad')) : undefined,
      productoId: getField('productoId'),
      tipo: getField('tipo'),
    };
  });
}

const productos = parseYamlDocs(path.join(backupDir, 'productos.yaml'));
const movimientos = parseYamlDocs(path.join(backupDir, 'movimientos.yaml'));
const historial = parseYamlDocs(path.join(backupDir, 'historialEdiciones.yaml'));

const prodMap = new Map(productos.map((p) => [p.id, p]));
const invalidQtyProducts = productos.filter((p) => p.cantidad === undefined || isNaN(p.cantidad) || p.cantidad < 0);
const orphanMovements = movimientos.filter((m) => !m.productoId || !prodMap.has(m.productoId));
const invalidQtyMovements = movimientos.filter((m) => m.cantidad === undefined || isNaN(m.cantidad) || m.cantidad <= 0);
const orphanHistory = historial.filter((h) => !h.productoId || !prodMap.has(h.productoId));

const movsByProd = new Map();
for (const m of movimientos) {
  if (!m.productoId) continue;
  if (!movsByProd.has(m.productoId)) movsByProd.set(m.productoId, []);
  movsByProd.get(m.productoId).push(m);
}
const productsWithoutMovements = productos.filter((p) => !movsByProd.has(p.id));

const report = {
  auditedBackup: backupDir,
  auditedAt: new Date().toISOString(),
  totals: {
    productos: productos.length,
    movimientos: movimientos.length,
    historialEdiciones: historial.length,
  },
  inconsistenciasConfirmadas: {
    productosConCantidadInvalidaONegativa: invalidQtyProducts.length,
    movimientosConCantidadInvalida: invalidQtyMovements.length,
  },
  anomaliasPotenciales: {
    movimientosHuerfanosSinProducto: orphanMovements.length,
    historialesHuerfanosSinProducto: orphanHistory.length,
  },
  informacionHistoricaInsuficiente: {
    productosSinMovimientosRegistrados: productsWithoutMovements.length,
    nota: 'Productos cargados históricamente (ej. vía importador anterior) sin movimiento inicial; no se modifican ni inventan saldos.',
  },
  registrosValidos: {
    productosConStockValido: productos.length - invalidQtyProducts.length,
    movimientosConReferenciaValida: movimientos.length - orphanMovements.length,
  },
};

const outPath = path.join(backupDir, 'audit-consistency-report.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
console.log(JSON.stringify(report, null, 2));
console.log('\n[Audit] Informe guardado fuera de Git en:', outPath);
