import { describe, it, expect } from 'vitest';
import { computeOperationalAlerts } from './alertsService';
import type { Producto } from '../types/product';
import type { CajaLogistica } from '../types/logistics';
import type { ConteoFisico } from '../types/operations';

describe('alertsService — computeOperationalAlerts', () => {
  it('detecta cajas en traslado, recepciones parciales, sin stock, sin sector y conteos pendientes', () => {
    const products: Producto[] = [
      { id: 'p1', codigo: 'A1', nombre: 'Tornillo 8mm', cantidad: 0, stockMinimo: 5 },
      { id: 'p2', codigo: 'A2', nombre: 'Mecha 10mm', cantidad: 2, stockMinimo: 5, sector: 'sector_1' },
    ];
    const boxes: CajaLogistica[] = [
      {
        id: 'b1',
        codigo: 'C-000001',
        estado: 'en_traslado',
        version: 2,
        ultimaVersionImpresa: 1,
        items: [{ productoId: 'p1', productoNombre: 'Tornillo 8mm', productoCodigo: 'A1', cantidadEsperada: 10, cantidadRecibida: 0 }],
      },
    ];
    const counts: ConteoFisico[] = [
      {
        id: 'cf1',
        codigo: 'CF-000001',
        alcance: 'sector',
        modoCiego: true,
        estado: 'finalizado',
        fechaInicioMs: Date.now() - 1000,
        items: [{ productoId: 'p1', productoNombre: 'Tornillo 8mm', productoCodigo: 'A1', stockTeoricoInicio: 0, cantidadFisica: 3 }],
      },
    ];

    const alerts = computeOperationalAlerts({ products, boxes, drafts: [], counts });
    const categories = alerts.map((a) => a.categoria);

    expect(categories).toContain('caja_en_traslado');
    expect(categories).toContain('comprobante_desactualizado');
    expect(categories).toContain('conteo_pendiente');
    expect(categories).toContain('sin_stock');
    expect(categories).toContain('stock_bajo');
    expect(categories).toContain('sin_ubicacion');
    // Las alertas de severidad 'alta' deben aparecer primero
    expect(alerts[0].severidad).toBe('alta');
  });
});
