import React, { useState, useEffect } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { CajaLogistica } from '@/types/logistics';
import { generateOperationId } from '@/services/inventoryTransactionService';
import { useToast } from '@/context/ToastContext';
import { CheckCircle2 } from 'lucide-react';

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
  const [qtys, setQtys] = useState<Record<string, string>>({});
  const [nota, setNota] = useState('');
  const [loading, setLoading] = useState(false);
  const [operationId, setOperationId] = useState(() => generateOperationId('rec'));

  useEffect(() => {
    if (box && isOpen) {
      const initial: Record<string, string> = {};
      box.items.forEach((it) => {
        const pending = Math.max(0, it.cantidadEsperada - it.cantidadRecibida);
        initial[it.productoId] = pending > 0 ? String(pending) : '0';
      });
      setQtys(initial);
      setNota('');
      setOperationId(generateOperationId('rec'));
    }
  }, [box, isOpen]);

  if (!box) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numeric: Record<string, number> = {};
    let totalToReceive = 0;

    for (const it of box.items) {
      const raw = qtys[it.productoId] ?? '0';
      const val = raw.trim() === '' ? 0 : parseInt(raw, 10);
      const pending = Math.max(0, it.cantidadEsperada - it.cantidadRecibida);
      if (isNaN(val) || val < 0 || val > pending) {
        showToast(`Cantidad inválida para "${it.productoNombre}" (máximo pendiente: ${pending})`, 'warning');
        return;
      }
      if (val > 0) {
        numeric[it.productoId] = val;
        totalToReceive += val;
      }
    }

    if (totalToReceive <= 0) {
      showToast('Ingresá al menos 1 unidad recibida para confirmar', 'warning');
      return;
    }

    try {
      setLoading(true);
      await onConfirmReceive({
        boxId: box.id,
        expectedVersion: box.version || 1,
        quantitiesByProductId: numeric,
        nota,
        operationId,
      });
      showToast(`Recepción de ${totalToReceive} u. confirmada para ${box.codigo}`, 'success');
      onClose();
    } catch (err: any) {
      showToast(err.message || 'Error al confirmar la recepción', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Recepción Física — ${box.codigo}`} maxWidth="lg">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3 text-xs text-emerald-950">
          Confirmá las cantidades <strong>realmente recibidas</strong> en el depósito. Si falta mercadería, dejá el valor menor para registrar una recepción parcial.
        </div>

        <div className="border border-slate-200 rounded-2xl divide-y divide-slate-100 max-h-72 overflow-y-auto">
          {box.items.map((it) => {
            const pending = Math.max(0, it.cantidadEsperada - it.cantidadRecibida);
            return (
              <div key={it.productoId} className="p-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 truncate">{it.productoNombre}</p>
                  <p className="text-[11px] text-slate-600 font-mono">
                    Esperado: {it.cantidadEsperada} · Recibido: {it.cantidadRecibida} · <strong>Pendiente: {pending}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    max={pending}
                    disabled={pending === 0}
                    value={qtys[it.productoId] ?? '0'}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === '' || /^\d+$/.test(v)) {
                        setQtys({ ...qtys, [it.productoId]: v });
                      }
                    }}
                    className="w-20 rounded-xl border border-slate-200 px-2.5 py-1.5 text-right font-mono font-bold text-slate-900 disabled:bg-slate-100"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <Input
          label="Observación de recepción (Opcional)"
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          placeholder="Ej: Recibido completo / Faltaron 2 cajas..."
        />

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button type="submit" loading={loading} icon={<CheckCircle2 className="w-4 h-4" />}>
            Confirmar Ingreso al Depósito
          </Button>
        </div>
      </form>
    </Modal>
  );
};
