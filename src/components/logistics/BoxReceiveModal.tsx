import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { CajaLogistica } from '@/types/logistics';
import { generateOperationId } from '@/services/inventoryTransactionService';
import { useToast } from '@/context/ToastContext';
import { PackageCheck, CheckSquare, Square, Edit3 } from 'lucide-react';

interface BoxReceiveModalProps {
  isOpen: boolean;
  onClose: () => void;
  box: CajaLogistica | null;
  onConfirmReceive: (params: {
    boxId: string;
    expectedVersion: number;
    quantitiesByProductId: Record<string, number>;
    nota?: string;
    operationId: string;
  }) => Promise<string>;
}

export const BoxReceiveModal: React.FC<BoxReceiveModalProps> = ({
  isOpen,
  onClose,
  box,
  onConfirmReceive,
}) => {
  const { showToast } = useToast();
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [customQty, setCustomQty] = useState<Record<string, string>>({});
  const [diffModeIds, setDiffModeIds] = useState<Record<string, boolean>>({});
  const [nota, setNota] = useState('');
  const [operationId, setOperationId] = useState('');
  const [loading, setLoading] = useState(false);

  const pendingItems = useMemo(() => {
    if (!box) return [];
    return (box.items || []).map((it) => {
      const esperada = Number(it.cantidadEsperada) || 0;
      const recibida = Number(it.cantidadRecibida) || 0;
      const pendiente = Math.max(0, esperada - recibida);
      return { ...it, esperada, recibida, pendiente };
    });
  }, [box]);

  const actionableItems = useMemo(() => pendingItems.filter((i) => i.pendiente > 0), [pendingItems]);

  useEffect(() => {
    if (isOpen && box) {
      setSelectedIds({});
      setCustomQty({});
      setDiffModeIds({});
      setNota('');
      setOperationId(generateOperationId('rec'));
    }
  }, [isOpen, box]);

  if (!box) return null;

  const allSelected =
    actionableItems.length > 0 && actionableItems.every((it) => selectedIds[it.productoId] === true);

  const toggleAll = () => {
    if (allSelected) {
      setSelectedIds({});
    } else {
      const next: Record<string, boolean> = {};
      actionableItems.forEach((it) => {
        next[it.productoId] = true;
      });
      setSelectedIds(next);
    }
  };

  const toggleItem = (productoId: string) => {
    setSelectedIds((prev) => ({ ...prev, [productoId]: !prev[productoId] }));
  };

  const getItemReceiveQty = (it: { productoId: string; pendiente: number }): number => {
    if (!selectedIds[it.productoId]) return 0;
    if (diffModeIds[it.productoId]) {
      const parsed = parseInt(customQty[it.productoId] || '', 10);
      return Number.isNaN(parsed) ? 0 : Math.min(it.pendiente, Math.max(0, parsed));
    }
    return it.pendiente;
  };

  const selectedCount = actionableItems.filter((it) => getItemReceiveQty(it) > 0).length;
  const totalUnitsToReceive = actionableItems.reduce((acc, it) => acc + getItemReceiveQty(it), 0);
  const remainingPendingCount = actionableItems.filter((it) => getItemReceiveQty(it) < it.pendiente).length;
  const diffRegisteredCount = actionableItems.filter(
    (it) => selectedIds[it.productoId] && diffModeIds[it.productoId] && getItemReceiveQty(it) !== it.pendiente
  ).length;

  const handleConfirm = async () => {
    const parsed: Record<string, number> = {};
    for (const it of actionableItems) {
      const qty = getItemReceiveQty(it);
      if (qty > 0) {
        parsed[it.productoId] = qty;
      }
    }

    if (Object.keys(parsed).length === 0) {
      showToast('Marcá al menos un producto recibido para confirmar.', 'warning');
      return;
    }

    try {
      setLoading(true);
      await onConfirmReceive({
        boxId: box.id,
        expectedVersion: box.version || 1,
        quantitiesByProductId: parsed,
        nota,
        operationId,
      });
      showToast(`Recepción de ${box.codigo} confirmada (+${totalUnitsToReceive} u. al stock).`, 'success');
      onClose();
    } catch (err: any) {
      showToast(err.message || 'No se pudo confirmar la recepción.', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Recibir ${box.codigo}`} maxWidth="lg">
      <div className="flex flex-col gap-3.5">
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-950">
          <PackageCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
          <p>
            <strong>Confirmar suma stock.</strong> Marcá solo lo que llegó al depósito. Lo que falte quedará pendiente.
          </p>
        </div>

        {/* Casilla superior: Seleccionar todos (2 pulsaciones para recibir completa) */}
        {actionableItems.length > 0 && (
          <button
            type="button"
            onClick={toggleAll}
            aria-pressed={allSelected}
            disabled={loading}
            className={`w-full p-3 rounded-2xl border-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
              allSelected
                ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-800'
            }`}
          >
            <span className="flex items-center gap-3 font-bold text-sm">
              {allSelected ? (
                <CheckSquare className="w-6 h-6 text-emerald-600 shrink-0" />
              ) : (
                <Square className="w-6 h-6 text-slate-400 shrink-0" />
              )}
              Seleccionar todos ({actionableItems.length} pendientes)
            </span>
            <span className="shrink-0 text-xs tabular-nums font-bold text-slate-600">
              {actionableItems.reduce((a, b) => a + b.pendiente, 0)} u.
            </span>
          </button>
        )}

        {/* Lista de productos con checklist rápido */}
        <div className="flex flex-col gap-2 sm:max-h-[48dvh] sm:overflow-y-auto sm:pr-1">
          {pendingItems.map((it) => {
            const isDone = it.pendiente <= 0;
            const isChecked = !isDone && selectedIds[it.productoId] === true;
            const isDiff = diffModeIds[it.productoId] === true;

            return (
              <div
                key={it.productoId}
                className={`rounded-2xl border transition-colors ${
                  isDone
                    ? 'bg-slate-50 border-slate-200'
                    : isChecked
                    ? 'bg-emerald-50/90 border-emerald-400 shadow-xs'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={isDone || isChecked}
                  disabled={isDone || loading}
                  onClick={() => toggleItem(it.productoId)}
                  className="flex w-full items-start justify-between gap-2 rounded-2xl p-3 text-left focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                >
                  <span className="flex items-start gap-3 min-w-0">
                    <span className="pt-0.5 shrink-0">
                      {isDone || isChecked ? (
                        <CheckSquare className="w-6 h-6 text-emerald-600" />
                      ) : (
                        <Square className="w-6 h-6 text-slate-500" />
                      )}
                    </span>
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="block text-sm font-bold text-slate-900 leading-snug">{it.productoNombre}</span>
                      <span className="block text-xs text-slate-600 mt-0.5">
                        {it.productoMarca?.trim() ? (
                          <span className="font-semibold text-indigo-700">{it.productoMarca}</span>
                        ) : (
                          <span className="text-slate-600">Sin marca</span>
                        )}
                        {it.productoCodigo && <span> · <span className="font-mono">{it.productoCodigo}</span></span>}
                        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                          <span className="text-slate-500">Esperado: <strong className="text-slate-700">{it.esperada}</strong></span>
                          {it.recibida > 0 && (
                            <span className="text-slate-500">Recibido antes: <strong className="text-slate-700">{it.recibida}</strong></span>
                          )}
                          <span className={isDone ? 'text-emerald-700 font-semibold' : 'text-amber-800 font-semibold'}>
                            Pendiente: <strong>{it.pendiente}</strong>
                          </span>
                        </span>
                      </span>
                    </span>
                  </span>

                  {!isDone && (
                    <span className="text-right shrink-0">
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        {isChecked ? 'Recibir ahora' : 'Pendiente'}
                      </span>
                      <span className={`text-base font-black font-mono ${isChecked ? 'text-emerald-700' : 'text-slate-700'}`}>
                        {isChecked ? `+${getItemReceiveQty(it)}` : `${it.pendiente}`}
                      </span>
                    </span>
                  )}
                </button>

                {/* Opción secundaria: Registrar diferencia */}
                {!isDone && (
                  <div className="px-3 pb-2 sm:pl-12">
                    {!isDiff ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIds((prev) => ({ ...prev, [it.productoId]: true }));
                          setDiffModeIds((prev) => ({ ...prev, [it.productoId]: true }));
                          setCustomQty((prev) => ({ ...prev, [it.productoId]: String(it.pendiente) }));
                        }}
                        disabled={loading}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-indigo-100 bg-indigo-50 px-3 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                      >
                        <Edit3 className="w-4 h-4" />
                        Registrar diferencia
                      </button>
                    ) : (
                      <label className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-700">Recibido real:</span>
                        <input
                          aria-label={`Cantidad recibida de ${it.productoNombre}`}
                          disabled={loading}
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={it.pendiente}
                          value={customQty[it.productoId] ?? ''}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === '' || /^\d+$/.test(v)) {
                              setCustomQty((prev) => ({ ...prev, [it.productoId]: v }));
                              setSelectedIds((prev) => ({ ...prev, [it.productoId]: true }));
                            }
                          }}
                          className="min-h-11 w-24 rounded-xl border border-indigo-300 bg-white px-2.5 py-1 text-base font-mono font-bold text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                        />
                        <span className="text-xs text-slate-600">de {it.pendiente}</span>
                      </label>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Botón fijo inferior con resumen */}
        <div className="pt-3 border-t border-slate-200 flex flex-col gap-2 sticky bottom-0 bg-white">
          <div role="status" className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs sm:text-sm font-semibold text-slate-700">
            <span>{selectedCount} seleccionado{selectedCount === 1 ? '' : 's'}</span>
            <span>·</span>
            <strong className="text-emerald-700">+{totalUnitsToReceive} unidad{totalUnitsToReceive === 1 ? '' : 'es'}</strong>
            <span>·</span>
            <span className="text-amber-800">{remainingPendingCount} pendiente{remainingPendingCount === 1 ? '' : 's'}</span>
            {diffRegisteredCount > 0 && (
              <>
                <span>·</span>
                <span className="text-indigo-700">{diffRegisteredCount} con diferencia</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" onClick={onClose} disabled={loading}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              className="min-w-0 flex-1 !bg-emerald-700 hover:!bg-emerald-800"
              onClick={handleConfirm}
              loading={loading}
              disabled={selectedCount === 0 || totalUnitsToReceive <= 0}
              icon={<PackageCheck className="w-4 h-4" />}
            >
              {totalUnitsToReceive > 0
                ? `Confirmar ingreso de ${totalUnitsToReceive} unidad${totalUnitsToReceive === 1 ? '' : 'es'}`
                : 'Seleccioná productos para confirmar'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
