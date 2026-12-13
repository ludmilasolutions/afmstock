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
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-medium">
          Marcá los productos que llegaron físicamente al depósito. Los que queden sin marcar seguirán pendientes.
        </div>

        {/* Casilla superior: Seleccionar todos (2 pulsaciones para recibir completa) */}
        {actionableItems.length > 0 && (
          <button
            type="button"
            onClick={toggleAll}
            className={`w-full p-3.5 rounded-2xl border-2 flex items-center justify-between transition-all cursor-pointer ${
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
            <span className="text-xs font-mono font-bold text-slate-600">
              {actionableItems.reduce((a, b) => a + b.pendiente, 0)} u.
            </span>
          </button>
        )}

        {/* Lista de productos con checklist rápido */}
        <div className="flex flex-col gap-2 max-h-[50vh] overflow-y-auto pr-0.5">
          {pendingItems.map((it) => {
            const isDone = it.pendiente <= 0;
            const isChecked = !isDone && selectedIds[it.productoId] === true;
            const isDiff = diffModeIds[it.productoId] === true;

            return (
              <div
                key={it.productoId}
                onClick={() => !isDone && toggleItem(it.productoId)}
                className={`p-3 rounded-2xl border transition-all ${
                  isDone
                    ? 'bg-slate-50 border-slate-200 opacity-60'
                    : isChecked
                    ? 'bg-emerald-50/90 border-emerald-400 shadow-xs cursor-pointer'
                    : 'bg-white border-slate-200 hover:border-slate-300 cursor-pointer'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="pt-0.5 shrink-0">
                      {isDone || isChecked ? (
                        <CheckSquare className="w-6 h-6 text-emerald-600" />
                      ) : (
                        <Square className="w-6 h-6 text-slate-300" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 leading-snug">{it.productoNombre}</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {it.productoMarca?.trim() ? (
                          <span className="font-semibold text-indigo-700">{it.productoMarca}</span>
                        ) : (
                          <span className="text-slate-400">Sin marca</span>
                        )}
                        {' · '}Esperado: <strong>{it.esperada}</strong> · Pendiente:{' '}
                        <strong className={isDone ? 'text-emerald-700' : 'text-amber-700'}>{it.pendiente}</strong>
                      </p>
                    </div>
                  </div>

                  {!isDone && (
                    <span className="text-base font-black font-mono text-emerald-700 shrink-0">
                      {isChecked ? `+${getItemReceiveQty(it)}` : `${it.pendiente}`}
                    </span>
                  )}
                </div>

                {/* Opción secundaria: Registrar diferencia */}
                {!isDone && (
                  <div
                    className="mt-2 pl-9 flex items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {!isDiff ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedIds((prev) => ({ ...prev, [it.productoId]: true }));
                          setDiffModeIds((prev) => ({ ...prev, [it.productoId]: true }));
                          setCustomQty((prev) => ({ ...prev, [it.productoId]: String(it.pendiente) }));
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-indigo-700 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Registrar diferencia
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-semibold text-slate-700">Recibido real:</label>
                        <input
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
                          className="w-20 rounded-xl border border-indigo-300 bg-white px-2.5 py-1 text-sm font-mono font-bold text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                        />
                        <span className="text-xs text-slate-500">de {it.pendiente}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Botón fijo inferior con resumen */}
        <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sticky bottom-0 bg-white">
          <div className="text-xs font-semibold text-slate-600">
            {selectedCount} producto{selectedCount === 1 ? '' : 's'} ·{' '}
            <strong className="text-emerald-700">+{totalUnitsToReceive} unidades</strong> al depósito
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose} disabled={loading}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirm}
              loading={loading}
              disabled={selectedCount === 0}
              icon={<PackageCheck className="w-4 h-4" />}
            >
              Confirmar Recepción
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
