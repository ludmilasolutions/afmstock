import React from 'react';
import { Producto } from '@/types/product';
import { SearchEngine } from '@/search/searchEngine';
import { formatBrandLabel } from '@/utils/brand';
import { Badge } from '@/components/common/Badge';
import { MapPin, Tag, SlidersHorizontal, Edit3, Archive, RotateCcw, History } from 'lucide-react';

interface ProductCardProps {
  product: Producto;
  searchQuery: string;
  onAdjust: (p: Producto) => void;
  onEdit: (p: Producto) => void;
  onDelete: (p: Producto) => void;
  onRestore?: (p: Producto) => void;
  onViewHistory: (p: Producto) => void;
  onViewDetail: (p: Producto) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  searchQuery,
  onAdjust,
  onEdit,
  onDelete,
  onRestore,
  onViewHistory,
  onViewDetail,
}) => {
  const stockStatus = SearchEngine.getStockStatus(product.cantidad, product.stockMinimo);

  return (
    <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs hover:shadow-sm transition-all flex flex-col gap-3">
      {/* Top Header: Nombre y Stock */}
      <div className="flex items-start justify-between gap-3">
        <div
          onClick={() => onViewDetail(product)}
          className="flex-1 cursor-pointer group"
        >
          <h4 className="font-semibold text-slate-900 text-sm leading-snug group-hover:text-indigo-600 transition-colors">
            {SearchEngine.highlightReact(product.nombre, searchQuery)}
          </h4>
          <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
            {product.marca && product.marca.trim() ? (
              <span className="text-xs font-semibold text-indigo-700/90">
                {SearchEngine.highlightReact(formatBrandLabel(product.marca), searchQuery)}
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">Sin marca</span>
            )}
            <span className="text-slate-300">·</span>
            <span className="text-[11px] font-mono text-slate-500 font-semibold">
              {SearchEngine.highlightReact(product.codigo || 'S/C', searchQuery)}
            </span>
          </div>
        </div>

        <div className="flex flex-col items-end flex-shrink-0">
          <span className={`text-2xl font-black tracking-tight font-mono ${stockStatus.colorClass}`}>
            {product.cantidad ?? 0}
          </span>
          <Badge variant={stockStatus.level} size="sm">
            {stockStatus.label}
          </Badge>
        </div>
      </div>

      {/* Meta tags - H-UI-01: text-slate-600 */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
        {product.categoria && (
          <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2 py-0.5 rounded-md text-[11px] font-medium border border-slate-200/60">
            <Tag className="w-3 h-3 text-slate-500" />
            {product.categoria}
          </span>
        )}
        {product.ubicacion && (
          <span className="inline-flex items-center gap-1 bg-slate-50 text-slate-600 px-2 py-0.5 rounded-md text-[11px] font-medium border border-slate-200/60">
            <MapPin className="w-3 h-3 text-slate-500" />
            {product.ubicacion}
          </span>
        )}
      </div>

      {/* Acciones - H-A11Y-04: aria-label en todos los botones */}
      <div className="flex items-center gap-1 pt-2 border-t border-slate-100 mt-0.5">
        {product.archivado ? (
          onRestore && (
            <button
              onClick={() => onRestore(product)}
              title="Restaurar Producto"
              aria-label={`Restaurar ${product.nombre}`}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-indigo-200/60"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar al Inventario</span>
            </button>
          )
        ) : (
          <>
            <button
              onClick={() => onAdjust(product)}
              title="Ajustar Stock"
              aria-label={`Ajustar stock de ${product.nombre}`}
              className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-xl text-xs font-semibold transition-colors cursor-pointer border border-amber-200/60"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Ajustar</span>
            </button>

            <button
              onClick={() => onEdit(product)}
              title="Editar Producto"
              aria-label={`Editar ${product.nombre}`}
              className="p-1.5 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
            </button>

            <button
              onClick={() => onViewHistory(product)}
              title="Ver Historial"
              aria-label={`Ver historial de ${product.nombre}`}
              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              <History className="w-4 h-4" />
            </button>

            <button
              onClick={() => onDelete(product)}
              title="Archivar Producto"
              aria-label={`Archivar ${product.nombre}`}
              className="p-1.5 text-slate-400 hover:text-amber-700 hover:bg-amber-50 rounded-xl transition-colors cursor-pointer"
            >
              <Archive className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
