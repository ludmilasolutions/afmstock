import React, { useMemo, useState } from 'react';
import { BarChart3, Download, Package, ArrowDownCircle, ArrowUpCircle, Box, MapPin } from 'lucide-react';
import type { Producto } from '../types/product';
import type { Movimiento } from '../types/movement';
import type { CajaLogistica, RetiroMultiple } from '../types/logistics';
import type { ConteoFisico, DepositoConfig } from '../types/operations';

interface StatisticsViewProps {
  products: Producto[];
  movements: Movimiento[];
  boxes: CajaLogistica[];
  withdrawals: RetiroMultiple[];
  counts: ConteoFisico[];
  config: DepositoConfig;
}

function toMs(ts: any): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts?.toDate === 'function') return ts.toDate().getTime();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

export const StatisticsView: React.FC<StatisticsViewProps> = ({
  products,
  movements,
  boxes,
  withdrawals,
  counts,
  config,
}) => {
  const [days, setDays] = useState<number>(30);

  const stats = useMemo(() => {
    const now = Date.now();
    const cutoff = days === 0 ? 0 : now - days * 24 * 60 * 60 * 1000;

    const activos = products.filter((p) => !p.archivado && !p.unificadoEnId);
    const archivados = products.filter((p) => p.archivado && !p.unificadoEnId);
    const unificados = products.filter((p) => Boolean(p.unificadoEnId));

    const movsPeriod = movements.filter((m) => (cutoff === 0 ? true : toMs(m.fecha) >= cutoff));
    const entradas = movsPeriod.filter((m) => m.tipo === 'entrada' || m.tipo === 'ajuste_positivo' || m.tipo === 'creacion');
    const salidas = movsPeriod.filter((m) => m.tipo === 'salida' || m.tipo === 'ajuste_negativo');

    // Top productos con mayor movimiento en el período
    const freqMap = new Map<string, { nombre: string; count: number }>();
    for (const m of movsPeriod) {
      if (!m.productoId) continue;
      const prev = freqMap.get(m.productoId) || { nombre: m.productoNombre || 'Producto', count: 0 };
      prev.count += 1;
      freqMap.set(m.productoId, prev);
    }
    const topMoved = Array.from(freqMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    // Productos sin movimiento reciente
    const movedIds = new Set(movsPeriod.map((m) => m.productoId));
    const sinMovimientoReciente = activos.filter((p) => !movedIds.has(p.id)).length;

    // Cajas
    const cajasPendientes = boxes.filter((b) => b.estado !== 'recibida_completa' && b.estado !== 'cancelada').length;
    const cajasRecibidas = boxes.filter((b) => b.estado === 'recibida_completa').length;

    // Distribución por sectores
    const sectorDist = config.sectores.map((s) => ({
      nombre: s.nombre,
      cantidad: activos.filter((p) => p.sector === s.id).length,
    }));
    const sinSector = activos.filter((p) => !p.sector).length;

    // Diferencias en conteos
    const totalDiffItems = counts.reduce(
      (acc, c) =>
        acc +
        c.items.filter((it) => it.cantidadFisica !== null && it.cantidadFisica !== it.stockTeoricoInicio).length,
      0
    );

    return {
      activos: activos.length,
      archivados: archivados.length,
      unificados: unificados.length,
      entradas: entradas.length,
      salidas: salidas.length,
      retiros: withdrawals.length,
      cajasPendientes,
      cajasRecibidas,
      topMoved,
      sinMovimientoReciente,
      sectorDist,
      sinSector,
      totalDiffItems,
    };
  }, [products, movements, boxes, withdrawals, counts, config, days]);

  const exportCsv = () => {
    const rows = [
      ['Métrica', 'Valor'],
      ['Productos activos', String(stats.activos)],
      ['Productos archivados', String(stats.archivados)],
      ['Productos unificados', String(stats.unificados)],
      [`Entradas (${days === 0 ? 'Todo' : `${days}d`})`, String(stats.entradas)],
      [`Salidas (${days === 0 ? 'Todo' : `${days}d`})`, String(stats.salidas)],
      ['Cajas pendientes', String(stats.cajasPendientes)],
      ['Cajas recibidas', String(stats.cajasRecibidas)],
      ['Retiros múltiples', String(stats.retiros)],
      ['Sin movimiento en período', String(stats.sinMovimientoReciente)],
      ['Diferencias detectadas en conteos', String(stats.totalDiffItems)],
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `afmstock-estadisticas-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="afm-module-head">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-indigo-600 shrink-0" />
            <span>Estadísticas y Reportes del Depósito</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Métricas operativas basadas exclusivamente en el inventario físico y movimientos registrados.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            aria-label="Período de estadísticas"
            className="afm-input min-h-11 px-3 py-2 text-sm font-medium text-slate-700 flex-1 sm:flex-initial"
          >
            <option value={7}>Últimos 7 días</option>
            <option value={30}>Últimos 30 días</option>
            <option value={90}>Últimos 90 días</option>
            <option value={0}>Todo el historial cargado</option>
          </select>
          <button
            onClick={exportCsv}
            className="inline-flex items-center justify-center gap-1.5 min-h-11 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <Package className="w-4 h-4 text-indigo-600" /> Catálogo
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stats.activos}</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {stats.archivados} archivados · {stats.unificados} unificados
          </p>
        </div>

        <div className="afm-panel p-4">
          <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <ArrowDownCircle className="w-4 h-4 text-emerald-600" /> Entradas
          </p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{stats.entradas}</p>
          <p className="text-xs text-slate-500 mt-0.5">movimientos en el período</p>
        </div>

        <div className="afm-panel p-4">
          <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <ArrowUpCircle className="w-4 h-4 text-rose-600" /> Salidas
          </p>
          <p className="text-2xl font-bold text-rose-700 mt-1">{stats.salidas}</p>
          <p className="text-xs text-slate-500 mt-0.5">{stats.retiros} retiros múltiples</p>
        </div>

        <div className="afm-panel p-4">
          <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <Box className="w-4 h-4 text-amber-600" /> Logística de Cajas
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stats.cajasPendientes}</p>
          <p className="text-xs text-slate-500 mt-0.5">pendientes · {stats.cajasRecibidas} recibidas</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top movimiento */}
        <div className="afm-panel p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Productos con mayor movimiento</h2>
          {stats.topMoved.length === 0 ? (
            <p className="text-sm text-slate-500">Sin movimientos registrados en el período.</p>
          ) : (
            <div className="space-y-2">
              {stats.topMoved.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-slate-700 [overflow-wrap:anywhere] min-w-0 pr-2">{item.nombre}</span>
                  <span className="font-bold text-indigo-600 shrink-0">{item.count} mov.</span>
                </div>
              ))}
            </div>
          )}
          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            Sin movimiento en el período: <strong>{stats.sinMovimientoReciente}</strong> productos activos.
          </p>
        </div>

        {/* Distribución por sectores */}
        <div className="afm-panel p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-indigo-600" /> Distribución por sectores
          </h2>
          <div className="space-y-2.5">
            {[...stats.sectorDist, { nombre: 'Sin asignar', cantidad: stats.sinSector }].map((row) => {
              const pct = stats.activos > 0 ? Math.round((row.cantidad / stats.activos) * 100) : 0;
              return (
                <div key={row.nombre} className="space-y-1">
                  <div className="flex justify-between text-xs font-medium text-slate-700">
                    <span className="[overflow-wrap:anywhere] min-w-0 pr-2">{row.nombre}</span>
                    <span className="shrink-0">
                      {row.cantidad} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
            Diferencias detectadas en conteos físicos: <strong>{stats.totalDiffItems}</strong> ítems.
          </p>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Nota: Las métricas históricas reflejan únicamente los movimientos disponibles en el historial cargado; los registros históricos incompletos se preservan sin completar artificialmente.
      </p>
    </div>
  );
};
