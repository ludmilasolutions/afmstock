#!/usr/bin/env node
/**
 * AFM STOCK — Benchmark de Rendimiento de Búsqueda sobre 500, 1.000, 5.000 y 10.000 productos
 */
import { performance } from 'node:perf_hooks';

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function runBench(size) {
  const brands = ['Candela', 'Bright', 'Bosch', '3M', 'Tigre', 'Bremen', 'Stanley', ''];
  const cats = ['Iluminación', 'Herramientas', 'Plomería', 'Electricidad', 'Fijaciones'];
  const items = Array.from({ length: size }, (_, i) => ({
    id: `p_${i}`,
    codigo: `PROD-${String(i).padStart(5, '0')}`,
    nombre: i === size - 1 ? 'Lámpara LED 7W fría' : `Artículo ferretería ${i} medida ${i % 20}mm`,
    marca: i === size - 1 ? 'Candela' : brands[i % brands.length],
    categoria: cats[i % cats.length],
    cantidad: i % 50,
  }));

  const query = 'lampara 7w fria candela';
  const kws = normalizeText(query).split(/\s+/);

  const t0 = performance.now();
  const hits = items.filter((p) => {
    const hay = normalizeText(`${p.nombre} ${p.marca} ${p.codigo} ${p.categoria}`);
    return kws.every((k) => hay.includes(k));
  });
  const ms = (performance.now() - t0).toFixed(2);
  console.log(`  Catálogo ${String(size).padStart(5, ' ')} productos -> ${ms} ms (hits: ${hits.length})`);
}

console.log('[Audit Performance] Benchmark de búsqueda combinada (nombre + medida + marca):');
for (const n of [500, 1000, 5000, 10000]) {
  runBench(n);
}
