import React from 'react';
import { Movimiento } from '@/types/movement';
import { formatDate } from '@/utils/formatters';
import { classifyMovementVisual } from '@/utils/movementVisuals';
import { RotateCcw } from 'lucide-react';

interface MovementCardProps {
  movement: Movimiento;
  onRevert: (m: Movimiento) => void;
}

export const MovementCard: React.FC<MovementCardProps> = ({ movement, onRevert }) => {
  const meta = classifyMovementVisual(movement);
  const isCreacion = movement.tipo === 'creacion';
  const isReversion = movement.tipo === 'reversion';
  const canRevert = !isCreacion && !isReversion && movement.tipo !== 'unificacion' && !movement.revertido;
  const hasBeforeAfter = movement.stockAnterior !== undefined && movement.stockPosterior !== undefined;

  return (
    <div className={`bg-white rounded-2xl p-3.5 border border-slate-200/90 shadow-xs flex items-start justify-between gap-3 ${movement.revertido ? 'opacity-65' : ''}`}>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${meta.badgeClass}`}>
            {meta.label}
          </span>
          {movement.revertido && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
              Revertido
            </span>
          )}
        </div>

        <h4 className="font-semibold text-slate-900 text-sm [overflow-wrap:anywhere]">
          {movement.productoNombre || 'Producto sin nombre'}
        </h4>

        <div className="text-xs text-slate-500 font-medium flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span>{formatDate(movement.fecha)}</span>
          {hasBeforeAfter && (
            <span className="font-mono text-slate-700">
              · Stock: {movement.stockAnterior} → <strong>{movement.stockPosterior}</strong>
            </span>
          )}
        </div>

        {movement.nota && (
          <p className="text-xs text-slate-600 [overflow-wrap:anywhere]">
            {movement.nota}
          </p>
        )}
      </div>

      <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
        <span className={`font-mono font-bold text-lg ${meta.qtyClass}`}>
          {meta.sign}
          {movement.cantidad}
        </span>

        {canRevert && (
          <button
            type="button"
            onClick={() => onRevert(movement)}
            title="Revertir movimiento"
            aria-label={`Revertir movimiento de ${movement.productoNombre}`}
            className="inline-flex items-center gap-1 min-h-10 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 rounded-xl transition-colors border border-rose-200/80 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Revertir</span>
          </button>
        )}
      </div>
    </div>
  );
};
