import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  mapRowToProducto,
  executeSupabaseStockMovement,
  confirmSupabaseMultiDirectIncome,
} from './supabase/inventorySupabaseService';

const rpcMock = vi.hoisted(() => vi.fn());
vi.mock('./supabase/client', () => ({
  DATA_BACKEND: 'supabase',
  isSupabaseConfigured: true,
  getSupabaseClient: () => ({ rpc: rpcMock }),
}));

beforeEach(() => {
  rpcMock.mockReset();
});

describe('Supabase Inventory Service — Mapeo de Productos y RPCs de Stock', () => {
  it('mapea correctamente una fila completa de PostgreSQL a Producto', () => {
    const row = {
      id: 'doc_123',
      codigo: 'PROD-0010',
      nombre: 'Pintura Epoxi Gris',
      cantidad: 25,
      stock_minimo: 8,
      categoria: 'Pinturas',
      ubicacion: 'Sector C',
      sector: 'sector_1',
      marca: 'Sinteplast',
      proveedor: 'Distribuidora Norte',
      notas: 'Secado rápido',
      archivado: false,
    };

    const producto = mapRowToProducto(row);
    expect(producto.id).toBe('doc_123');
    expect(producto.codigo).toBe('PROD-0010');
    expect(producto.nombre).toBe('Pintura Epoxi Gris');
    expect(producto.cantidad).toBe(25);
    expect(producto.stockMinimo).toBe(8);
    expect(producto.categoria).toBe('Pinturas');
    expect(producto.ubicacion).toBe('Sector C');
    expect(producto.sector).toBe('sector_1');
    expect(producto.marca).toBe('Sinteplast');
    expect(producto.archivado).toBe(false);
  });

  it('soporta filas históricas con campos nulos o faltantes (resiliencia)', () => {
    const producto = mapRowToProducto({
      id: 'legacy_1',
      nombre: null,
      cantidad: null,
      stock_minimo: undefined,
    });
    expect(producto.id).toBe('legacy_1');
    expect(producto.nombre).toBe('Sin nombre');
    expect(producto.cantidad).toBe(0);
    expect(producto.stockMinimo).toBe(5);
    expect(producto.codigo).toBe('');
    expect(producto.ubicacion).toBeUndefined();
  });

  it('ejecuta movimiento de stock vía RPC transaccional', async () => {
    rpcMock.mockResolvedValueOnce({ data: 'op_12345678', error: null });
    const id = await executeSupabaseStockMovement({
      operationId: 'op_12345678',
      productoId: 'p1',
      tipo: 'entrada',
      cantidad: 5,
      nota: 'Ingreso manual',
    });
    expect(id).toBe('op_12345678');
    expect(rpcMock).toHaveBeenCalledWith('rpc_execute_stock_movement', {
      p_operation_id: 'op_12345678',
      p_producto_id: 'p1',
      p_tipo: 'entrada',
      p_cantidad: 5,
      p_nota: 'Ingreso manual',
      p_usuario: 'ferreteriacarnevale@gmail.com',
    });
  });

  it('ejecuta ingreso directo múltiple atómico vía rpc_confirm_multi_direct_income', async () => {
    rpcMock.mockResolvedValueOnce({
      data: {
        id: 'inc_op_1',
        codigo: 'I-000001',
        itemCount: 2,
        totalUnits: 7,
        idempotent: false,
        results: [
          {
            productoId: 'p1',
            productoNombre: 'Lámpara',
            productoCodigo: 'L1',
            productoMarca: 'Candela',
            cantidad: 5,
            stockAnterior: 10,
            stockPosterior: 15,
            movimientoId: 'inc_op_1_0',
          },
          {
            productoId: 'p2',
            productoNombre: 'Mecha',
            productoCodigo: 'M1',
            productoMarca: 'Bosch',
            cantidad: 2,
            stockAnterior: 3,
            stockPosterior: 5,
            movimientoId: 'inc_op_1_1',
          },
        ],
      },
      error: null,
    });

    const res = await confirmSupabaseMultiDirectIncome({
      operationId: 'inc_op_1',
      items: [
        { productoId: 'p1', cantidad: 5 },
        { productoId: 'p2', cantidad: 2 },
      ],
      observaciones: 'Remito 12',
    });

    expect(res.codigo).toBe('I-000001');
    expect(res.totalUnits).toBe(7);
    expect(res.results).toHaveLength(2);
    expect(res.results[0].stockPosterior).toBe(15);
  });

  it('propaga errores de validación del servidor en ingreso directo múltiple', async () => {
    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'No autorizado' },
    });

    await expect(
      confirmSupabaseMultiDirectIncome({
        operationId: 'inc_unauth_1',
        items: [{ productoId: 'p1', cantidad: 1 }],
      })
    ).rejects.toThrow(/permiso/i);
  });
});
