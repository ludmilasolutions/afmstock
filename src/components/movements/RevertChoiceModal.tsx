import { useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/common/Modal';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { Button } from '@/components/common/Button';
import { DATA_BACKEND } from '@/services/supabase/client';
import { getReceiptContext, type ReceiptAction, type ReceiptContext } from '@/services/supabase/inventorySupabaseService';
import type { Movimiento } from '@/types/movement';

type Props = {
  movement: Movimiento;
  onSubmit: (operationId: string, action?: ReceiptAction) => Promise<void>;
  onClose: () => void;
};

export function RevertChoiceModal({ movement, onSubmit, onClose }: Props) {
  const lookup = DATA_BACKEND === 'supabase' && movement.tipo === 'entrada';
  const [box, setBox] = useState<ReceiptContext | null | undefined>(lookup ? undefined : null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [operationId] = useState(() => crypto.randomUUID());
  const submitting = useRef(false);

  useEffect(() => {
    if (!lookup) return;
    let active = true;
    getReceiptContext(movement.id)
      .then(result => { if (active) setBox(result); })
      .catch(err => { if (active) setError(err.message || 'No se pudo consultar la caja.'); });
    return () => { active = false; };
  }, [lookup, movement.id]);

  const close = () => { if (!submitting.current) onClose(); };
  const submit = async (action?: ReceiptAction) => {
    if (submitting.current || box === undefined || (action === 'cancel' && box?.blockedReason)) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await onSubmit(operationId, action);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo revertir el movimiento.');
      submitting.current = false;
      setBusy(false);
    }
  };

  if (box === null) {
    const subtract = ['entrada', 'ajuste_positivo', 'creacion'].includes(movement.tipo);
    return <ConfirmModal isOpen title="¿Revertir este movimiento?"
      message={error || `Se ${subtract ? 'restarán' : 'devolverán'} ${movement.cantidad} unidades de ${movement.productoNombre}. Se conservará el historial original.`}
      confirmLabel="Confirmar reversión" variant="warning" loading={busy}
      onCancel={close} onConfirm={() => submit()} />;
  }

  return <Modal isOpen onClose={close} title={box ? '¿Qué querés hacer con la caja?' : 'Verificando recepción'} maxWidth="sm">
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      {!box && !error && <p role="status">Consultando la caja…</p>}
      {box && <>
        <p className="text-sm text-slate-700 break-words"><strong>{box.codigo}</strong> · Se descontarán {movement.cantidad} unidades de {movement.productoNombre}. Solo se revierte esta entrada y se conserva el historial.</p>
        <Button className="w-full min-h-12" loading={busy} onClick={() => submit('leave_pending')}>
          Revertir y dejar pendiente
        </Button>
        <p className="text-sm text-slate-600">Podrás volver a recibir las unidades pendientes.</p>
        <Button className="w-full min-h-12" variant="danger" disabled={busy || !!box.blockedReason} onClick={() => submit('cancel')}>
          Revertir y cancelar caja
        </Button>
        <p className="text-sm text-slate-600">{box.blockedReason || 'La caja dejará de aparecer en pendientes.'}</p>
      </>}
      <Button className="w-full min-h-12" variant="secondary" disabled={busy} onClick={close}>Volver</Button>
    </div>
  </Modal>;
}
