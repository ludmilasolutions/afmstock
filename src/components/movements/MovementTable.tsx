import React from 'react';
import { Movimiento } from '@/types/movement';
import { formatDate } from '@/utils/formatters';
import { classifyMovementVisual } from '@/utils/movementVisuals';
import { ArrowDownCircle, ArrowUpCircle, PlusCircle, RotateCcw, PackageCheck, SlidersHorizontal, ClipboardCheck } from 'lucide-react';

interface MovementTableProps {
  movements: Movimiento[];
  onRevert: (m: Movimiento) => void;
}

function renderTypeIcon(kind: ReturnType<typeof classifyMovementVisual>['kind']) {
  switch (kind) {
    case 'recepcion_caja':
      return <PackageCheck className="w-3.5 h-3.5 text-teal-700" />;
    case 'ingreso_directo':
      return <ArrowDownCircle className="w-3.5 h-3.5 text-emerald-600" />;
    case 'conteo_fisico':
      return <ClipboardCheck className="w-3.5 h-3.5 text-violet-700" />;
    case 'ajuste':
      return <SlidersHorizontal className="w-3.5 h-3.5 text-sky-700" />;
    case 'reversion':
      return <RotateCcw className="w-3.5 h-3.5 text-amber-700" />;
    case 'creacion':
      return <PlusCircle className="w-3.5 h-3.5 text-indigo-600" />;
    default:
      return <ArrowUpCircle className="w-3.5 h-3.5 text-rose-600" />;
  }
}

export const MovementTable: React.FC<MovementTableProps> = ({ movements, onRevert }) => {
  return (
    <div className="w-full bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-800">
          <thead className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider select-none">
            <tr>
              <th className="py-3.5 px-4">Tipo</th>
              <th className="py-3.5 px-4">Producto</th>
              <th className="py-3.5 px-4 text-right">Cantidad</th>
              <th className="py-3.5 px-4 text-right">Stock</th>
              <th className="py-3.5 px-4">Nota / Motivo</th>
              <th className="py-3.5 px-4">Fecha y Hora</th>
              <th className="py-3.5 px-4 text-center">Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {movements.map((m) => {
              const meta = classifyMovementVisual(m);
              const isCreacion = m.tipo === 'creacion';
              const isReversion = m.tipo === 'reversion';
              const canRevert = !isCreacion && !isReversion && m.tipo !== 'unificacion' && !m.revertido;
              const hasBeforeAfter = m.stockAnterior !== undefined && m.stockPosterior !== undefined;

              return (
                <tr key={m.id} className={`hover:bg-indigo-50/30 transition-colors ${m.revertido ? 'opacity-65' : ''}`}>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${meta.badgeClass}`}>
                        {renderTypeIcon(meta.kind)}
                        <span>{meta.label}</span>
                      </span>
                      {m.revertido && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          Revertido
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-4 font-semibold text-slate-900">
                    {m.productoNombre || 'Producto sin nombre'}
                  </td>

                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <span className={`font-mono font-bold text-base ${meta.qtyClass}`}>
                      {meta.sign}
                      {m.cantidad}
                    </span>
                  </td>

                  <td className="py-3 px-4 text-right whitespace-nowrap font-mono text-xs text-slate-600">
                    {hasBeforeAfter ? (
                      <span>
                        {m.stockAnterior} → <strong className="text-slate-900">{m.stockPosterior}</strong>
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>

                  <td className="py-3 px-4 text-xs text-slate-600 font-medium max-w-xs truncate" title={m.nota || ''}>
                    {m.nota || '—'}
                  </td>

                  <td className="py-3 px-4 text-xs text-slate-500 font-medium whitespace-nowrap">
                    {formatDate(m.fecha)}
                  </td>

                  <td className="py-3 px-4 text-center whitespace-nowrap">
                    {canRevert ? (
                      <button
                        type="button"
                        onClick={() => onRevert(m)}
                        title="Revertir este movimiento y reajustar stock"
                        aria-label={`Revertir este movimiento y reajustar stock de ${m.productoNombre}`}
                        className="inline-flex items-center gap-1 min-h-9 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-lg transition-colors border border-rose-200 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Revertir</span>
                      </button>
                    ) : (
                      <span className="text-slate-400 text-xs">{m.revertido ? 'Revertido' : '—'}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
