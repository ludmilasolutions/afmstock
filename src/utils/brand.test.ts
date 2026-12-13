import { describe, it, expect } from 'vitest';
import { extractUniqueBrands, formatBrandLabel, normalizeBrandKey } from './brand';
import { SearchEngine } from '@/search/searchEngine';
import { evaluateDuplicatePair } from '@/search/duplicateDetector';
import type { Producto } from '@/types/product';

const CATALOG: Producto[] = [
  { id: '1', codigo: 'L-01', nombre: 'Lámpara LED 7W fría', marca: 'CANDELA', categoria: 'Iluminación', cantidad: 20, stockMinimo: 5 },
  { id: '2', codigo: 'L-02', nombre: 'Lámpara LED 7W fría', marca: 'bright', categoria: 'Iluminación', cantidad: 15, stockMinimo: 5 },
  { id: '3', codigo: 'L-03', nombre: 'Lámpara LED 7W fría', marca: '', categoria: 'Iluminación', cantidad: 5, stockMinimo: 5 },
  { id: '4', codigo: 'M-08', nombre: 'Mecha acero rápido 8mm', marca: '  Bosch  ', categoria: 'Herramientas', cantidad: 10, stockMinimo: 2 },
];

describe('Marca: normalización, búsqueda combinada y protección de duplicados', () => {
  it('normaliza marcas con mayúsculas, minúsculas y espacios sin mutar datos', () => {
    expect(normalizeBrandKey('  CANDELA  ')).toBe('candela');
    expect(formatBrandLabel('  candela  ')).toBe('Candela');
    expect(formatBrandLabel('3m')).toBe('3M');

    const brands = extractUniqueBrands([
      { marca: 'Candela' },
      { marca: 'CANDELA' },
      { marca: '  candela ' },
      { marca: 'bright' },
      { marca: '' },
    ]);
    expect(brands).toEqual([
      { key: 'bright', label: 'Bright', count: 1 },
      { key: 'candela', label: 'Candela', count: 3 },
    ]);
  });

  it('encuentra productos combinando nombre, medida y marca en cualquier orden', () => {
    expect(SearchEngine.performLocalSearch(CATALOG, 'lampara 7w fria candela').map((p) => p.id)).toEqual(['1']);
    expect(SearchEngine.performLocalSearch(CATALOG, 'lampara bright 7w').map((p) => p.id)).toEqual(['2']);
    expect(SearchEngine.performLocalSearch(CATALOG, 'candela fria').map((p) => p.id)).toEqual(['1']);
    expect(SearchEngine.performLocalSearch(CATALOG, 'bright').map((p) => p.id)).toEqual(['2']);
    expect(SearchEngine.performLocalSearch(CATALOG, 'mecha 8mm bosch').map((p) => p.id)).toEqual(['4']);
  });

  it('NO marca como duplicados dos productos con mismo nombre pero marca diferente (CANDELA vs BRIGHT)', () => {
    const match = evaluateDuplicatePair(
      { nombre: 'Lámpara LED 7W fría', marca: 'BRIGHT' },
      CATALOG[0] // CANDELA
    );
    expect(match).toBeNull();
  });

  it('genera advertencia posible (no exacta) cuando uno de los dos productos no tiene marca', () => {
    const match = evaluateDuplicatePair(
      { nombre: 'Lámpara LED 7W fría', marca: '' },
      CATALOG[0] // CANDELA
    );
    expect(match).not.toBeNull();
    expect(match?.level).toBe('possible');
  });
});
