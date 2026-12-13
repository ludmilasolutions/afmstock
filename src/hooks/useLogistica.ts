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

export function useLogistica() {
  const { user } = useAuth();
  const [boxes, setBoxes] = useState<CajaLogistica[]>([]);
  const [transfers, setTransfers] = useState<TrasladoLogistico[]>([]);
  const [withdrawals, setWithdrawals] = useState<RetiroMultiple[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setBoxes([]);
      setTransfers([]);
      setWithdrawals([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    if (DATA_BACKEND === 'supabase') {
      const supabase = getSupabaseClient();
      Promise.all([
        supabase.from('cajas').select('*').order('created_at', { ascending: false }).limit(100),
        supabase.from('traslados').select('*').order('created_at', { ascending: false }).limit(50),
        supabase.from('retiros').select('*').order('created_at', { ascending: false }).limit(100),
      ]).then(([bRes, tRes, rRes]) => {
        setBoxes((bRes.data || []) as any);
        setTransfers((tRes.data || []) as any);
        setWithdrawals((rRes.data || []) as any);
        setLoading(false);
      });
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
  }, [user]);

  const email = user?.email || 'ferreteriacarnevale@gmail.com';

  const handleCreateBox = useCallback(
    (params: { items: Omit<BoxItem, 'cantidadRecibida'>[]; observaciones?: string; asDraft?: boolean }) =>
      createBox(params),
    []
  );

  const handleUpdateBox = useCallback(
    (params: { boxId: string; items: BoxItem[]; observaciones?: string; motivo?: string }) =>
      updateBoxItems(params),
    []
  );

  const handleTransitionBox = useCallback(
    (boxId: string, status: 'preparada' | 'en_traslado' | 'cancelada', motivo?: string) =>
      transitionBoxStatus(boxId, status, motivo),
    []
  );

  const handlePrintRequest = useCallback(
    (boxId: string, version: number) => recordBoxPrintRequest(boxId, version),
    []
  );

  const handleCreateTransfer = useCallback(
    (params: { cajaIds: string[]; observaciones?: string }) => createTransfer(params),
    []
  );

  const handleReceiveBox = useCallback(
    (params: {
      boxId: string;
      expectedVersion: number;
      quantitiesByProductId: Record<string, number>;
      nota?: string;
      operationId?: string;
    }) => receiveBoxItems({ ...params, userEmail: email }),
    [email]
  );

  const handleConfirmWithdrawal = useCallback(
    (params: { items: RetiroItem[]; observaciones?: string; operationId?: string }) =>
      confirmMultiWithdrawal({ ...params, userEmail: email }),
    [email]
  );

  return {
    boxes,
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
