import { describe, it, expect } from 'vitest';
import { mapRowToMovimiento } from './supabase/inventorySupabaseService';
import type { Movimiento } from '@/types/movement';

describe('MovementsService (Supabase Native) — Lógica y Mapeo Adaptativo', () => {
  it('mapea correctamente una fila de movimiento estándar de PostgreSQL', () => {
    const rawMov = {
      id: 'mov_1',
      producto_id: 'prod_456',
      producto_nombre: 'Arandela Plana 3/8',
      tipo: 'entrada',
      cantidad: 50,
      stock_anterior: 10,
      stock_posterior: 60,
      nota: 'Compra mayorista',
      usuario: 'ferreteriacarnevale@gmail.com',
      created_at: '2026-12-14T10:00:00Z',
    };

    const mov = mapRowToMovimiento(rawMov);
    expect(mov.id).toBe('mov_1');
    expect(mov.productoId).toBe('prod_456');
    expect(mov.productoNombre).toBe('Arandela Plana 3/8');
    expect(mov.tipo).toBe('entrada');
    expect(mov.cantidad).toBe(50);
    expect(mov.stockAnterior).toBe(10);
    expect(mov.stockPosterior).toBe(60);
    expect(mov.nota).toBe('Compra mayorista');
    expect(mov.usuario).toBe('ferreteriacarnevale@gmail.com');
  });

  it('tolera movimientos históricos con campos faltantes', () => {
    const mov = mapRowToMovimiento({
      id: 'mov_broken',
      producto_id: 'p1',
      producto_nombre: 'Desconocido',
      tipo: 'entrada',
      cantidad: '10',
    });
    expect(mov.id).toBe('mov_broken');
    expect(mov.cantidad).toBe(10);
    expect(mov.nota).toBeUndefined();
    expect(mov.revertido).toBe(false);
  });

  it('valida reglas de negocio para cálculo de reversión de stock', () => {
    const movEntrada: Movimiento = {
      id: 'm1',
      productoId: 'p1',
      productoNombre: 'Pintura',
      tipo: 'entrada',
      cantidad: 10,
    };

    const revertirEntrada = (stockActual: number, cantidadARevertir: number) => {
      if (stockActual < cantidadARevertir) {
        throw new Error('Stock insuficiente: revertirlo dejaría el inventario en negativo.');
      }
      return stockActual - cantidadARevertir;
    };

    expect(revertirEntrada(15, movEntrada.cantidad)).toBe(5);
    expect(() => revertirEntrada(5, movEntrada.cantidad)).toThrow(/Stock insuficiente/);
  });
});
