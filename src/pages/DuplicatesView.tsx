import React, { useState, useMemo } from 'react';
import { Producto } from '@/types/product';
import { Movimiento } from '@/types/movement';
import { analyzeCatalogDuplicates, DuplicateLevel } from '@/search/duplicateDetector';
import { MergeProductModal } from '@/components/duplicates/MergeProductModal';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { GitMerge, CheckCircle2, XCircle, Sparkles } from 'lucide-react';

const DISMISSED_KEY = 'afm_dismissed_duplicates_v1';

function loadDismissed(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

interface DuplicatesViewProps {
  products: Producto[];
  movements: Movimiento[];
  onMergeProducts: (params: {
    primaryId: string;
    secondaryId: string;
    finalStock: number;
    finalName: string;
    finalCodigo?: string;
    finalMarca?: string;
    finalCategoria?: string;
    finalUbicacion?: string;
    motivo: string;
    operationId: string;
  }) => Promise<void>;
}

export const DuplicatesView: React.FC<DuplicatesViewProps> = ({
  products,
  movements,
  onMergeProducts,
}) => {
  const [dismissed, setDismissed] = useState<Set<string>>(() => loadDismissed());
  const [levelFilter, setLevelFilter] = useState<'all' | DuplicateLevel>('all');
  const [pairToMerge, setPairToMerge] = useState<[Producto, Producto] | null>(null);

  const movCountByProduct = useMemo(() => {
    const map = new Map<string, number>();
    movements.forEach((m) => map.set(m.productoId, (map.get(m.productoId) || 0) + 1));
    return map;
  }, [movements]);

  const groups = useMemo(
    () => analyzeCatalogDuplicates(products, dismissed),
    [products, dismissed]
  );

  const filteredGroups = useMemo(
    () => (levelFilter === 'all' ? groups : groups.filter((g) => g.level === levelFilter)),
    [groups, levelFilter]
  );

  const handleDismiss = (pairId: string) => {
    const next = new Set(dismissed);
    next.add(pairId);
    setDismissed(next);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(Array.from(next)));
    } catch {
      // ignore storage quota
    }
  };

  const levelBadge = (level: DuplicateLevel) => {
    if (level === 'exact') return <Badge variant="critical" size="sm">Coincidencia exacta</Badge>;
    if (level === 'high') return <Badge variant="low" size="sm">Alta similitud</Badge>;
    return <Badge variant="indigo" size="sm">Posible duplicado</Badge>;
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="afm-panel flex flex-col gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-slate-900">Centro de Productos Duplicados</h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Revisá posibles artículos repetidos lado a lado. Nada se fusiona automáticamente: vos elegís qué conservar y confirmás el stock físico real.
            </p>
          </div>
        </div>

        <div className="afm-filter-row flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'all', label: `Todos (${groups.length})` },
            { id: 'exact', label: `Exactos (${groups.filter((g) => g.level === 'exact').length})` },
            { id: 'high', label: `Alta similitud (${groups.filter((g) => g.level === 'high').length})` },
            { id: 'possible', label: `Posibles (${groups.filter((g) => g.level === 'possible').length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setLevelFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                levelFilter === tab.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filteredGroups.length === 0 ? (
        <div className="afm-panel p-8 sm:p-12 border-dashed text-center flex flex-col items-center gap-2">
          <CheckCircle2 className="w-9 h-9 text-emerald-500" />
          <h4 className="text-sm font-bold text-slate-800">Sin duplicados pendientes en esta categoría</h4>
          <p className="text-xs text-slate-500">El catálogo no presenta coincidencias activas con el filtro seleccionado.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          {filteredGroups.map((g) => {
            const [a, b] = g.products;
            return (
              <div
                key={g.id}
                className="afm-panel p-4 md:p-5 flex flex-col gap-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center flex-wrap gap-2 min-w-0">
                    {levelBadge(g.level)}
                    <span className="text-xs font-semibold text-slate-600 [overflow-wrap:anywhere]">
                      {g.reasons.join(' · ')}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-11 sm:min-h-9"
                      onClick={() => handleDismiss(g.id)}
                      icon={<XCircle className="w-3.5 h-3.5" />}
                    >
                      Son distintos
                    </Button>
                    <Button
                      size="sm"
                      className="min-h-11 sm:min-h-9"
                      onClick={() => setPairToMerge([a, b])}
                      icon={<GitMerge className="w-3.5 h-3.5" />}
                    >
                      Unificar...
                    </Button>
                  </div>
                </div>

                {/* Comparación lado a lado */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[a, b].map((prod) => (
                    <div
                      key={prod.id}
                      className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 [overflow-wrap:anywhere]">{prod.nombre}</p>
                        <p className="text-xs font-mono text-slate-500 mt-0.5 [overflow-wrap:anywhere]">{prod.codigo || 'S/C'}</p>
                        <p className="text-xs text-slate-600 mt-1 [overflow-wrap:anywhere]">
                          {prod.categoria || 'Sin categoría'} · {prod.marca || 'Sin marca'} · {movCountByProduct.get(prod.id) || 0} movs.
                        </p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <span className="text-xs text-slate-500 block">Stock</span>
                        <span className="text-lg font-black font-mono text-slate-900">{prod.cantidad ?? 0}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <MergeProductModal
        isOpen={Boolean(pairToMerge)}
        onClose={() => setPairToMerge(null)}
        pair={pairToMerge}
        onConfirmMerge={onMergeProducts}
      />
    </div>
  );
};
