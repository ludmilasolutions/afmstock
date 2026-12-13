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
