import React, { useMemo } from 'react';
import { ShieldCheck, AlertTriangle, Info, ArrowRight, Copy, MapPin } from 'lucide-react';
import type { Producto } from '../types/product';
import type { Movimiento } from '../types/movement';
import { analyzeCatalogDuplicates } from '../search/duplicateDetector';

interface QualityCenterViewProps {
  products: Producto[];
  movements: Movimiento[];
  history: { productoId?: string }[];
  onNavigate: (section: string) => void;
}

export const QualityCenterView: React.FC<QualityCenterViewProps> = ({
  products,
  movements,
  history,
  onNavigate,
}) => {
  const analysis = useMemo(() => {
    const active = products.filter((p) => !p.archivado && !p.unificadoEnId);
    const productIds = new Set(products.map((p) => p.id));

    // Códigos repetidos
    const codeCounts = new Map<string, Producto[]>();
    for (const p of active) {
      const code = (p.codigo || '').trim().toUpperCase();
      if (!code) continue;
      const list = codeCounts.get(code) || [];
      list.push(p);
      codeCounts.set(code, list);
    }
    const repeatedCodes = Array.from(codeCounts.entries()).filter(([, list]) => list.length > 1);

    const duplicateGroups = analyzeCatalogDuplicates(active);
    const sinUbicacion = active.filter((p) => !p.sector);
    const sinCategoria = active.filter((p) => !p.categoria || p.categoria.trim() === '');
    const sinCodigo = active.filter((p) => !p.codigo || p.codigo.trim() === '');
    const archivables = active.filter((p) => (p.cantidad || 0) === 0);

    const invalidMovements = movements.filter((m) => typeof m.cantidad !== 'number' || m.cantidad <= 0 || Number.isNaN(m.cantidad));
    const orphanHistory = history.filter((h) => h.productoId && !productIds.has(h.productoId));

    const movedProductIds = new Set(movements.map((m) => m.productoId));
    const sinTrazabilidad = active.filter((p) => !movedProductIds.has(p.id));

    return {
      activeCount: active.length,
      repeatedCodes,
      duplicateGroups,
      sinUbicacion,
      sinCategoria,
      sinCodigo,
      archivables,
      invalidMovements,
      orphanHistory,
      sinTrazabilidad,
    };
  }, [products, movements, history]);

  return (
    <div className="space-y-6">
      <div className="afm-module-head">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-indigo-600 shrink-0" />
            <span>Centro de Calidad del Inventario</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Diagnóstico de consistencia del catálogo. Distingue errores reales de campos opcionales y nunca altera existencias automáticamente.
          </p>
        </div>
      </div>

      {/* Errores / Riesgos reales */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4" />
          Atención recomendada (integridad y duplicados)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-500">Grupos de posibles duplicados</p>
            <p className="text-3xl font-bold text-slate-900">{analysis.duplicateGroups.length}</p>
            <button
              onClick={() => onNavigate('duplicates')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
            >
              <Copy className="w-3.5 h-3.5" />
              Abrir Centro de Duplicados
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-500">Códigos repetidos exactos</p>
            <p className="text-3xl font-bold text-slate-900">{analysis.repeatedCodes.length}</p>
            <p className="text-xs text-slate-500">
              {analysis.repeatedCodes.length === 0
                ? 'Sin códigos duplicados en productos activos.'
                : `Ej: ${analysis.repeatedCodes.slice(0, 3).map(([c]) => c).join(', ')}`}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-500">Registros históricos preservados</p>
            <p className="text-sm text-slate-700">
              • Movimientos históricos inválidos: <strong>{analysis.invalidMovements.length}</strong>
              <br />• Ediciones huérfanas: <strong>{analysis.orphanHistory.length}</strong>
              <br />• Activos sin movimientos: <strong>{analysis.sinTrazabilidad.length}</strong>
            </p>
            <p className="text-[11px] text-slate-500">Se conservan intactos por trazabilidad histórica.</p>
          </div>
        </div>
      </div>

      {/* Campos opcionales y organización */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <Info className="w-4 h-4" />
          Organización y campos opcionales (no son errores)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="afm-panel p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-500">Sin sector asignado</p>
            <p className="text-2xl font-bold text-slate-900">{analysis.sinUbicacion.length}</p>
            <button
              onClick={() => onNavigate('sectors')}
              className="inline-flex items-center gap-1.5 min-h-11 px-2 -ml-2 rounded-lg text-xs font-semibold text-indigo-600 hover:bg-indigo-50 hover:underline cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5" />
              Asignar sectores
            </button>
          </div>

          <div className="afm-panel p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-500">Sin categoría</p>
            <p className="text-2xl font-bold text-slate-900">{analysis.sinCategoria.length}</p>
            <p className="text-xs text-slate-500">Campo opcional</p>
          </div>

          <div className="afm-panel p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-500">Sin código</p>
            <p className="text-2xl font-bold text-slate-900">{analysis.sinCodigo.length}</p>
            <p className="text-xs text-slate-500">Campo opcional</p>
          </div>

          <div className="afm-panel p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-500">Archivables (stock 0)</p>
            <p className="text-2xl font-bold text-slate-900">{analysis.archivables.length}</p>
            <p className="text-xs text-slate-500">Candidatos a archivo si ya no se trabajan</p>
          </div>
        </div>
      </div>
    </div>
  );
};
