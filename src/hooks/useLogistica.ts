import { useState, useEffect, useCallback } from 'react';
import {
  CajaLogistica,
  TrasladoLogistico,
  RetiroMultiple,
  BoxItem,
  RetiroItem,
} from '@/types/logistics';
import {
  subscribeBoxes,
  subscribeTransfers,
  subscribeWithdrawals,
  createBox,
  updateBoxItems,
  transitionBoxStatus,
  recordBoxPrintRequest,
  createTransfer,
  receiveBoxItems,
  confirmMultiWithdrawal,
} from '@/services/logisticsService';
import { useAuth } from '@/context/AuthContext';
import { DATA_BACKEND, getSupabaseClient } from '@/services/supabase/client';
import {
  createSupabaseBox,
  cancelSupabaseBox,
  createSupabaseTransfer,
  updateSupabaseBox,
  transitionSupabaseBoxToPrepared,
  recordSupabaseBoxPrint,
  receiveSupabaseBoxItems,
  confirmSupabaseMultiWithdrawal,
} from '@/services/supabase/inventorySupabaseService';

export function useLogistica() {
  const { user } = useAuth();
  const [boxes, setBoxes] = useState<CajaLogistica[]>([]);
  const [transfers, setTransfers] = useState<TrasladoLogistico[]>([]);
  const [withdrawals, setWithdrawals] = useState<RetiroMultiple[]>([]);
  const [loading, setLoading] = useState(true);

  const userId = user?.uid ?? null;

  const refreshSupabaseLogistics = useCallback(async () => {
    if (DATA_BACKEND !== 'supabase') return;
    const supabase = getSupabaseClient();
    const [bRes, tRes, rRes] = await Promise.all([
      supabase.from('cajas').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('traslados').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('retiros').select('*').order('created_at', { ascending: false }).limit(100),
    ]);
    setBoxes(
      (bRes.data || []).map((r: any) => ({
        id: r.id,
        codigo: r.codigo,
        estado: r.estado,
        version: r.version ?? 1,
        items: Array.isArray(r.items) ? r.items : [],
        observaciones: r.observaciones || '',
        trasladoId: r.traslado_id || undefined,
        trasladoCodigo: r.traslado_codigo || undefined,
        ultimaVersionImpresa: r.ultima_version_impresa ?? undefined,
        fechaCreacion: r.created_at,
        fechaActualizacion: r.updated_at,
        historialEventos: Array.isArray(r.historial_eventos) ? r.historial_eventos : [],
      }))
    );
    setTransfers(
      (tRes.data || []).map((r: any) => ({
        id: r.id,
        codigo: r.codigo,
        cajaIds: Array.isArray(r.caja_ids) ? r.caja_ids : [],
        cajaCodigos: Array.isArray(r.caja_codigos) ? r.caja_codigos : [],
        estado: r.estado,
        observaciones: r.observaciones || '',
        fechaCreacion: r.created_at,
      }))
    );
    setWithdrawals(
      (rRes.data || []).map((r: any) => ({
        id: r.id,
        codigo: r.codigo,
        estado: r.estado || 'confirmado',
        items: Array.isArray(r.items) ? r.items : [],
        observaciones: r.observaciones || '',
        operationId: r.operation_id || r.id,
        movimientoIds: Array.isArray(r.movimiento_ids) ? r.movimiento_ids : [],
        fechaCreacion: r.created_at,
      }))
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!userId) {
      setBoxes([]);
      setTransfers([]);
      setWithdrawals([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    if (DATA_BACKEND === 'supabase') {
      refreshSupabaseLogistics().catch(() => setLoading(false));
      return;
    }

    let readyCount = 0;
    const markReady = () => {
      readyCount++;
      if (readyCount >= 3) setLoading(false);
    };

    const unsubBoxes = subscribeBoxes(
      (data) => {
        setBoxes(data);
        markReady();
      },
      () => markReady()
    );
    const unsubTransfers = subscribeTransfers(
      (data) => {
        setTransfers(data);
        markReady();
      },
      () => markReady()
    );
    const unsubWithdrawals = subscribeWithdrawals(
      (data) => {
        setWithdrawals(data);
        markReady();
      },
      () => markReady()
    );

    return () => {
      unsubBoxes();
      unsubTransfers();
      unsubWithdrawals();
    };
  }, [userId, refreshSupabaseLogistics]);

  const email = user?.email || 'ferreteriacarnevale@gmail.com';

  const handleCreateBox = useCallback(
    async (params: { items: Omit<BoxItem, 'cantidadRecibida'>[]; observaciones?: string; asDraft?: boolean }) => {
      if (DATA_BACKEND === 'supabase') {
        const res = await createSupabaseBox(params);
        await refreshSupabaseLogistics();
        return res;
      }
      return await createBox(params);
    },
    [refreshSupabaseLogistics]
  );

  const handleUpdateBox = useCallback(
    async (params: { boxId: string; items: BoxItem[]; observaciones?: string; motivo?: string }) => {
      if (DATA_BACKEND === 'supabase') {
        const box = boxes.find((candidate) => candidate.id === params.boxId);
        if (!box) throw new Error('La caja no está cargada. Actualizá la pantalla.');
        await updateSupabaseBox({ ...params, expectedVersion: box.version });
        await refreshSupabaseLogistics();
        return;
      }
      return await updateBoxItems(params);
    },
    [boxes, refreshSupabaseLogistics]
  );

  const handleTransitionBox = useCallback(
    async (boxId: string, status: 'preparada' | 'en_traslado' | 'cancelada', motivo?: string) => {
      if (DATA_BACKEND === 'supabase') {
        if (status === 'cancelada') {
          const box = boxes.find((candidate) => candidate.id === boxId);
          if (!box) throw new Error('La caja no está cargada. Actualizá la pantalla.');
          await cancelSupabaseBox({ boxId, boxVersion: box.version, motivo });
          await refreshSupabaseLogistics();
          return;
        }
        if (status === 'en_traslado') throw new Error('Para iniciar un traslado, seleccioná las cajas desde el módulo de logística.');
        await transitionSupabaseBoxToPrepared(boxId, motivo);
        await refreshSupabaseLogistics();
        return;
      }
      return await transitionBoxStatus(boxId, status, motivo);
    },
    [boxes, refreshSupabaseLogistics]
  );

  const handlePrintRequest = useCallback(
    async (boxId: string, version: number) => {
      if (DATA_BACKEND === 'supabase') {
        await recordSupabaseBoxPrint(boxId, version);
        await refreshSupabaseLogistics();
        return;
      }
      return await recordBoxPrintRequest(boxId, version);
    },
    [refreshSupabaseLogistics]
  );

  const handleCreateTransfer = useCallback(
    async (params: { cajaIds: string[]; observaciones?: string }) => {
      if (DATA_BACKEND === 'supabase') {
        const result = await createSupabaseTransfer(params);
        await refreshSupabaseLogistics();
        return result;
      }
      return createTransfer(params);
    },
    [refreshSupabaseLogistics]
  );

  const handleReceiveBox = useCallback(
    async (params: {
      boxId: string;
      expectedVersion: number;
      quantitiesByProductId: Record<string, number>;
      nota?: string;
      operationId?: string;
    }) => {
      if (DATA_BACKEND === 'supabase') {
        const opId = await receiveSupabaseBoxItems({
          operationId: params.operationId || `rec_${Date.now()}`,
          boxId: params.boxId,
          expectedVersion: params.expectedVersion,
          quantitiesByProductId: params.quantitiesByProductId,
          nota: params.nota,
          usuario: email,
        });
        await refreshSupabaseLogistics();
        return opId;
      }
      return await receiveBoxItems({ ...params, userEmail: email });
    },
    [email, refreshSupabaseLogistics]
  );

  const handleConfirmWithdrawal = useCallback(
    async (params: { items: RetiroItem[]; observaciones?: string; operationId?: string }) => {
      if (DATA_BACKEND === 'supabase') {
        const res = await confirmSupabaseMultiWithdrawal({
          operationId: params.operationId || `ret_${Date.now()}`,
          items: params.items,
          observaciones: params.observaciones,
          usuario: email,
        });
        await refreshSupabaseLogistics();
        return res;
      }
      return await confirmMultiWithdrawal({ ...params, userEmail: email });
    },
    [email, refreshSupabaseLogistics]
  );

  return {
    boxes,
    refreshSupabaseLogistics,
    transfers,
    withdrawals,
    loading,
    createBox: handleCreateBox,
    updateBoxItems: handleUpdateBox,
    transitionBoxStatus: handleTransitionBox,
    recordBoxPrintRequest: handlePrintRequest,
    createTransfer: handleCreateTransfer,
    receiveBoxItems: handleReceiveBox,
    confirmMultiWithdrawal: handleConfirmWithdrawal,
  };
}
