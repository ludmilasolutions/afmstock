import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, it, expect, vi } from 'vitest';
import { RevertChoiceModal } from './RevertChoiceModal';
import { revertSupabaseMovement, type ReceiptAction } from '@/services/supabase/inventorySupabaseService';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/services/supabase/client', () => ({ DATA_BACKEND: 'supabase', getSupabaseClient: () => ({ rpc }) }));
const movement = { id: 'test-receipt', tipo: 'entrada' as const, productoId: 'p', productoNombre: 'Producto', cantidad: 2 };
const receipt = { boxId: 'box', codigo: 'C-TEST', blockedReason: null };
beforeEach(() => { rpc.mockReset(); });
function open() {
  const close = vi.fn();
  const submit = async (operationId: string, boxAction?: ReceiptAction) => {
    await revertSupabaseMovement({ operationId, movimientoId: movement.id, boxAction });
  };
  render(<RevertChoiceModal movement={movement} onSubmit={submit} onClose={close} />);
  return close;
}
it.each([['dejar pendiente','leave_pending'], ['cancelar caja','cancel']])('envía la decisión %s una sola vez', async (label, action) => {
  rpc.mockResolvedValueOnce({ data: receipt }).mockImplementation((_, args) => Promise.resolve({ data: args.p_operation_id }));
  const close = open();
  const button = await screen.findByRole('button', { name: new RegExp(label) });
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(rpc.mock.calls).toEqual([
    ['rpc_receipt_context', { p_movimiento_id: movement.id }],
    ['rpc_revert_box_receipt', { p_movimiento_id: movement.id, p_operation_id: expect.any(String), p_motivo: '', p_box_action: action }],
  ]);
});
it('explica la recepción activa sin impedir dejar pendiente', async () => {
  rpc.mockResolvedValueOnce({ data: { ...receipt, blockedReason: 'Quedan recepciones activas' } });
  open();
  expect(await screen.findByText('Quedan recepciones activas')).toBeVisible();
  expect(screen.getByText('Revertir y cancelar caja')).toBeDisabled();
  expect(screen.getByText('Revertir y dejar pendiente')).toBeEnabled();
});
it('conserva la confirmación y el endpoint habitual para entradas sin caja', async () => {
  rpc.mockResolvedValueOnce({ data: null }).mockImplementation((_, args) => Promise.resolve({ data: args.p_operation_id }));
  const close = open();
  fireEvent.click(await screen.findByText('Confirmar reversión'));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(rpc.mock.calls[1][0]).toBe('rpc_revert_movement');
  expect(rpc.mock.calls[1][1]).not.toHaveProperty('p_box_action');
});
it('no ofrece una reversión si la consulta falla', async () => {
  rpc.mockResolvedValueOnce({ error: { message: 'Sin conexión' } });
  open();
  expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión');
  expect(screen.queryByRole('button', { name: /rever/i })).toBeNull();
});
it('reintenta con el mismo identificador ante una respuesta incierta', async () => {
  rpc.mockResolvedValueOnce({ data: receipt }).mockResolvedValueOnce({ data: 'incorrecto' })
    .mockImplementation((_, args) => Promise.resolve({ data: args.p_operation_id }));
  const close = open();
  fireEvent.click(await screen.findByText('Revertir y cancelar caja'));
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(close).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Revertir y cancelar caja'));
  await waitFor(() => expect(close).toHaveBeenCalledOnce());
  expect(rpc.mock.calls[1]).toEqual(rpc.mock.calls[2]);
});
