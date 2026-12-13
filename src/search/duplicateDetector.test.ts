import { describe, it, expect } from 'vitest';
import {
  normalizeHardwareName,
  findPotentialDuplicates,
  analyzeCatalogDuplicates,
  makePairKey,
} from './duplicateDetector';
import { Producto } from '@/types/product';

const catalog: Producto[] = [
  { id: '1', codigo: 'PROD-0001', nombre: 'Tornillo autoperforante 8mm', cantidad: 100, stockMinimo: 10, categoria: 'Fijaciones', marca: 'Tels' },
  { id: '2', codigo: 'PROD-0002', nombre: 'Mecha 8 mm', cantidad: 15, stockMinimo: 5, categoria: 'Herramientas', marca: 'Aliafor' },
  { id: '3', codigo: 'PROD-0003', nombre: 'Mecha 10 mm', cantidad: 12, stockMinimo: 5, categoria: 'Herramientas', marca: 'Aliafor' },
  { id: '4', codigo: 'PROD-0004', nombre: 'Caño PVC Ø110', cantidad: 8, stockMinimo: 2, categoria: 'Plomería', marca: 'Tigre' },
  { id: '5', codigo: 'PROD-0005', nombre: 'Cinta Aisladora Negra 20m', cantidad: 30, stockMinimo: 5, categoria: 'Electricidad', marca: '3M', aliases: ['Cinta 3M negra'], codigosAlternativos: ['OLD-99'] },
];

describe('DuplicateDetector (Vocabulario de Ferretería)', () => {
  it('normaliza abreviaturas, medidas y símbolos de ferretería', () => {
    expect(normalizeHardwareName('Tornillo autoperf 8 mm')).toBe('tornillo autoperforante 8mm');
    expect(normalizeHardwareName('Caño PVC Ø110')).toBe('cano pvc 110');
    expect(normalizeHardwareName('Mecha de 8 mm')).toBe('mecha 8mm');
  });

  it('detecta abreviaturas y orden invertido de palabras', () => {
    const r1 = findPotentialDuplicates({ nombre: 'Tornillo autoperf 8mm' }, catalog);
    expect(r1.length).toBeGreaterThan(0);
    expect(r1[0].product.id).toBe('1');

    const r2 = findPotentialDuplicates({ nombre: 'Autoperforante tornillo 8mm' }, catalog);
    expect(r2.length).toBeGreaterThan(0);
    expect(r2[0].product.id).toBe('1');
  });

  it('detecta Caño PVC 110 frente a Caño PVC Ø110 y Mecha de 8 frente a Mecha 8 mm', () => {
    const rCano = findPotentialDuplicates({ nombre: 'Caño PVC 110' }, catalog);
    expect(rCano[0].product.id).toBe('4');
    expect(rCano[0].level).toBe('possible');

    const rMecha = findPotentialDuplicates({ nombre: 'Mecha de 8' }, catalog);
    expect(rMecha.some((m) => m.product.id === '2')).toBe(true);
    // No debe marcar Mecha 10 mm como duplicado de Mecha de 8
    expect(rMecha.some((m) => m.product.id === '3')).toBe(false);
  });

  it('detecta coincidencias por código exacto y código alternativo (producto unificado)', () => {
    const r = findPotentialDuplicates({ nombre: 'Otro nombre', codigo: 'OLD-99' }, catalog);
    expect(r.length).toBe(1);
    expect(r[0].product.id).toBe('5');
    expect(r[0].level).toBe('exact');
  });

  it('respeta pares descartados en analyzeCatalogDuplicates', () => {
    const withDup: Producto[] = [
      ...catalog,
      { id: '6', codigo: 'PROD-0006', nombre: 'Caño PVC 110', cantidad: 4, stockMinimo: 2, categoria: 'Plomería', marca: 'Tigre' },
    ];
    const groups = analyzeCatalogDuplicates(withDup);
    expect(groups.some((g) => g.id === makePairKey('4', '6'))).toBe(true);

    const filtered = analyzeCatalogDuplicates(withDup, new Set([makePairKey('4', '6')]));
    expect(filtered.some((g) => g.id === makePairKey('4', '6'))).toBe(false);
  });
});
