import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }));
vi.mock('./client', () => ({ getSupabaseClient: () => ({ rpc: rpcMock }) }));

import {
  cancelSupabaseBox,
  createSupabaseTransfer,
  processSupabaseDraft,
  updateSupabaseBox,
  transitionSupabaseBoxToPrepared,
  recordSupabaseBoxPrint,
  updateSupabaseProductMetadata,
  setSupabaseProductArchived,
} from './inventorySupabaseService';

describe('cancelSupabaseBox contract', () => {
  beforeEach(() => rpcMock.mockReset());

  it('uses the transactional RPC and a stable operation id for retry', async () => {
    rpcMock.mockResolvedValue({ data: { ok: true, boxId: 'box-1', estado: 'cancelada', idempotent: false }, error: null });

    const args = { boxId: 'box-1', boxVersion: 3, motivo: 'Prueba cancelación' };
    await expect(cancelSupabaseBox(args)).resolves.toEqual({ boxId: 'box-1', estado: 'cancelada', idempotent: false });
    await cancelSupabaseBox(args);

    expect(rpcMock).toHaveBeenCalledTimes(2);
    expect(rpcMock).toHaveBeenNthCalledWith(1, 'rpc_cancel_box', {
      p_operation_id: 'cancel_box-1_3',
      p_box_id: 'box-1',
      p_motivo: 'Prueba cancelación',
    });
    expect(rpcMock.mock.calls[0]).toEqual(rpcMock.mock.calls[1]);
  });

  it('turns an RLS authorization error into a clear Spanish message', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { code: '42501', message: 'technical details' } });
    await expect(cancelSupabaseBox({ boxId: 'box-1', boxVersion: 1 })).rejects.toThrow('No tenés permiso para cancelar esta caja.');
  });

  it('rejects an unexpected RPC response', async () => {
    rpcMock.mockResolvedValue({ data: { ok: true, boxId: 'other', estado: 'cancelada' }, error: null });
    await expect(cancelSupabaseBox({ boxId: 'box-1', boxVersion: 1 })).rejects.toThrow('La respuesta de cancelación no fue válida.');
  });

  it('routes transfer creation to its Supabase transaction', async () => {
    rpcMock.mockResolvedValue({ data: { id: 'transfer-id', codigo: 'T-000001' }, error: null });
    await expect(createSupabaseTransfer({ cajaIds: ['box-1'], observaciones: 'Motivo' })).resolves.toEqual({ id: 'transfer-id', codigo: 'T-000001' });
    expect(rpcMock).toHaveBeenCalledWith('rpc_create_transfer', expect.objectContaining({
      p_caja_ids: ['box-1'],
      p_observaciones: 'Motivo',
    }));
    expect(rpcMock.mock.calls[0][1].p_operation_id).toBeTruthy();
  });

  it('routes draft stock processing to the atomic Supabase RPC with a retry-stable id', async () => {
    rpcMock.mockResolvedValue({ data: { operationId: 'draft_process_draft-1' }, error: null });
    await expect(processSupabaseDraft({ draftId: 'draft-1', productId: 'product-1', tipo: 'entrada', cantidad: 2 }))
      .resolves.toBe('draft_process_draft-1');
    expect(rpcMock).toHaveBeenCalledWith('rpc_process_draft_to_stock', expect.objectContaining({
      p_operation_id: 'draft_process_draft-1',
      p_draft_id: 'draft-1',
      p_producto_id: 'product-1',
      p_tipo: 'entrada',
      p_cantidad: 2,
    }));
  });

  it('routes box editing, preparation, and print logging through secured RPCs', async () => {
    rpcMock.mockResolvedValue({ data: { id: 'box-1' }, error: null });
    const items = [{ productoId: 'p1', productoNombre: 'P', productoCodigo: 'P1', cantidadEsperada: 2, cantidadRecibida: 0 }];
    await updateSupabaseBox({ boxId: 'box-1', expectedVersion: 2, items, observaciones: 'obs', motivo: 'edit' });
    await transitionSupabaseBoxToPrepared('box-1', 'lista');
    await recordSupabaseBoxPrint('box-1', 2);
    expect(rpcMock.mock.calls.map((call) => call[0])).toEqual(['rpc_update_box', 'rpc_transition_box', 'rpc_record_box_print']);
    expect(rpcMock.mock.calls[0][1]).toMatchObject({ p_box_id: 'box-1', p_expected_version: 2, p_items: items });
    expect(rpcMock.mock.calls[1][1]).toMatchObject({ p_box_id: 'box-1', p_estado: 'preparada' });
    expect(rpcMock.mock.calls[2][1]).toEqual({ p_box_id: 'box-1', p_version: 2 });
  });

  it('routes product metadata and archive changes through audited RPCs', async () => {
    rpcMock.mockResolvedValue({ data: { id: 'p1', archivado: true }, error: null });
    await updateSupabaseProductMetadata('p1', { nombre: 'Nuevo nombre', codigo: 'X1', cantidad: 999, stockMinimo: 4 });
    await setSupabaseProductArchived('p1', true);
    expect(rpcMock.mock.calls[0][0]).toBe('rpc_update_product_metadata');
    expect(rpcMock.mock.calls[0][1].p_payload).toEqual({ nombre: 'Nuevo nombre', codigo: 'X1', stock_minimo: 4 });
    expect(rpcMock.mock.calls[0][1].p_payload).not.toHaveProperty('cantidad');
    expect(rpcMock.mock.calls[1]).toEqual(['rpc_set_product_archived', expect.objectContaining({ p_producto_id: 'p1', p_archivado: true })]);
  });
});
