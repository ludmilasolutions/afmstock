import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchSupabaseMovements } from '@/services/supabase/inventorySupabaseService';

const rowsFixture = [
  { id: 'm_06', producto_id: 'p1', producto_nombre: 'A', tipo: 'entrada', cantidad: 1, stock_anterior: 0, stock_posterior: 1, created_at: '2026-12-15T10:00:05.000Z' },
  { id: 'm_05', producto_id: 'p1', producto_nombre: 'A', tipo: 'entrada', cantidad: 1, stock_anterior: 1, stock_posterior: 2, created_at: '2026-12-15T10:00:00.000Z' },
  { id: 'm_04', producto_id: 'p1', producto_nombre: 'A', tipo: 'entrada', cantidad: 1, stock_anterior: 2, stock_posterior: 3, created_at: '2026-12-15T10:00:00.000Z' },
  { id: 'm_03', producto_id: 'p1', producto_nombre: 'A', tipo: 'entrada', cantidad: 1, stock_anterior: 3, stock_posterior: 4, created_at: '2026-12-15T10:00:00.000Z' },
  { id: 'm_02', producto_id: 'p1', producto_nombre: 'A', tipo: 'entrada', cantidad: 1, stock_anterior: 4, stock_posterior: 5, created_at: '2026-12-15T10:00:00.000Z' },
  { id: 'm_01', producto_id: 'p1', producto_nombre: 'A', tipo: 'entrada', cantidad: 1, stock_anterior: 5, stock_posterior: 6, created_at: '2026-12-15T09:59:00.000Z' },
];

let liveDataset = [...rowsFixture];
let capturedOrFilter: string | null = null;
let capturedOrders: { col: string; ascending: boolean }[] = [];

vi.mock('@/services/supabase/client', () => ({
  DATA_BACKEND: 'supabase',
  isSupabaseConfigured: true,
  getSupabaseClient: () => ({
    from: () => {
      let current = [...liveDataset];
      let limitVal = 250;
      const builder: any = {
        select: () => builder,
        order: (col: string, opts: { ascending: boolean }) => {
          capturedOrders.push({ col, ascending: opts.ascending });
          return builder;
        },
        limit: (n: number) => {
          limitVal = n;
          return builder;
        },
        lt: (col: string, val: string) => {
          current = current.filter((r: any) => String(r[col]) < val);
          return builder;
        },
        or: (expr: string) => {
          capturedOrFilter = expr;
          const m = expr.match(/created_at\.lt\."([^"]+)",and\(created_at\.eq\."([^"]+)",id\.lt\."([^"]+)"\)/);
          if (m) {
            const [, tsLt, tsEq, idLt] = m;
            current = current.filter(
              (r) => r.created_at < tsLt || (r.created_at === tsEq && r.id < idLt)
            );
          }
          return builder;
        },
        then: (resolve: any) => {
          current.sort((a, b) =>
            b.created_at !== a.created_at
              ? b.created_at.localeCompare(a.created_at)
              : b.id.localeCompare(a.id)
          );
          resolve({ data: current.slice(0, limitVal), error: null });
        },
      };
      return builder;
    },
  }),
}));

beforeEach(() => {
  liveDataset = [...rowsFixture];
  capturedOrFilter = null;
  capturedOrders = [];
});

describe('Paginación keyset de movimientos (v4.3.1)', () => {
  it('ordena determinísticamente por (created_at DESC, id DESC) y recorre fechas idénticas sin omitir ni duplicar', async () => {
    const page1 = await fetchSupabaseMovements(2);
    expect(capturedOrders).toEqual([
      { col: 'created_at', ascending: false },
      { col: 'id', ascending: false },
    ]);
    expect(page1.map((m) => m.id)).toEqual(['m_06', 'm_05']);

    // Page boundary cae en medio de 4 filas con created_at idéntico (10:00:00.000Z)
    const last1 = page1[page1.length - 1];
    const page2 = await fetchSupabaseMovements(2, { createdAt: String(last1.fecha), id: last1.id });
    expect(capturedOrFilter).toContain('and(created_at.eq."2026-12-15T10:00:00.000Z",id.lt."m_05")');
    expect(page2.map((m) => m.id)).toEqual(['m_04', 'm_03']);

    const last2 = page2[page2.length - 1];
    const page3 = await fetchSupabaseMovements(2, { createdAt: String(last2.fecha), id: last2.id });
    expect(page3.map((m) => m.id)).toEqual(['m_02', 'm_01']);

    const allIds = [...page1, ...page2, ...page3].map((m) => m.id);
    expect(allIds).toEqual(['m_06', 'm_05', 'm_04', 'm_03', 'm_02', 'm_01']);
    expect(new Set(allIds).size).toBe(6);
  });

  it('no omite ni duplica registros si ocurren nuevas inserciones durante la paginación', async () => {
    const page1 = await fetchSupabaseMovements(2);
    expect(page1.map((m) => m.id)).toEqual(['m_06', 'm_05']);

    // Llegan 2 nuevos movimientos más recientes mientras el usuario navega
    liveDataset.unshift(
      { id: 'm_08', producto_id: 'p1', producto_nombre: 'A', tipo: 'entrada', cantidad: 1, stock_anterior: 6, stock_posterior: 7, created_at: '2026-12-15T10:01:00.000Z' },
      { id: 'm_07', producto_id: 'p1', producto_nombre: 'A', tipo: 'entrada', cantidad: 1, stock_anterior: 7, stock_posterior: 8, created_at: '2026-12-15T10:00:30.000Z' }
    );

    const last1 = page1[page1.length - 1];
    const page2 = await fetchSupabaseMovements(2, { createdAt: String(last1.fecha), id: last1.id });
    expect(page2.map((m) => m.id)).toEqual(['m_04', 'm_03']);
  });
});
