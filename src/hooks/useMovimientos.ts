import { useState, useEffect, useCallback, useMemo } from 'react';
import type { Movimiento, MovimientoInput } from '@/types/movement';
import {
  fetchSupabaseMovements,
  executeSupabaseStockMovement,
  revertSupabaseMovement,
  type ReceiptAction,
} from '@/services/supabase/inventorySupabaseService';
import { useAuth } from '@/context/AuthContext';

const PAGE_SIZE = 250;

export function useMovimientos() {
  const { user } = useAuth();
  const [recentMovements, setRecentMovements] = useState<Movimiento[]>([]);
  const [olderMovements, setOlderMovements] = useState<Movimiento[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const userId = user?.uid ?? null;

  useEffect(() => {
    if (!userId) {
      setRecentMovements([]);
      setOlderMovements([]);
      setHasMore(false);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetchSupabaseMovements(PAGE_SIZE)
      .then((items) => {
        if (cancelled) return;
        setRecentMovements(items);
        setOlderMovements([]);
        setHasMore(items.length >= PAGE_SIZE);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err : new Error(String(err)));
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const movements = useMemo(() => {
    const recentIds = new Set(recentMovements.map((m) => m.id));
    return [...recentMovements, ...olderMovements.filter((m) => !recentIds.has(m.id))];
  }, [recentMovements, olderMovements]);

  const loadMoreMovements = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    const lastLoaded = movements[movements.length - 1];
    const createdAt = typeof lastLoaded?.fecha === 'string' ? lastLoaded.fecha : undefined;
    const id = lastLoaded?.id;
    if (!createdAt || !id) {
      setHasMore(false);
      return;
    }
    setLoadingMore(true);
    try {
      const older = await fetchSupabaseMovements(PAGE_SIZE, { createdAt, id });
      setHasMore(older.length >= PAGE_SIZE);
      setOlderMovements((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...prev, ...older.filter((m) => !seen.has(m.id))];
      });
    } catch (err: any) {
      setError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, movements]);

  const refreshMovements = useCallback(async () => {
    if (!userId) return;
    try {
      const items = await fetchSupabaseMovements(PAGE_SIZE);
      setRecentMovements(items);
      setHasMore(items.length >= PAGE_SIZE);
    } catch (err: any) {
      setError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [userId]);

  const addMovement = useCallback(
    async (input: MovimientoInput) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      const res = await executeSupabaseStockMovement({
        operationId: input.operationId || `mov_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
        productoId: input.productoId,
        tipo: input.tipo,
        cantidad: input.cantidad,
        nota: input.nota,
        usuario: email,
      });
      refreshMovements().catch(() => {});
      return res;
    },
    [user, refreshMovements]
  );

  const revert = useCallback(
    async (movement: Movimiento, motivo?: string, operationId?: string, boxAction?: ReceiptAction) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      const result = await revertSupabaseMovement({
        operationId: operationId || crypto.randomUUID(),
        movimientoId: movement.id,
        motivo,
        usuario: email,
        boxAction,
      });
      setRecentMovements((current) =>
        current.map((item) =>
          item.id === movement.id ? { ...item, revertido: true, revertidoPorId: result } : item
        )
      );
      setOlderMovements((current) =>
        current.map((item) =>
          item.id === movement.id ? { ...item, revertido: true, revertidoPorId: result } : item
        )
      );
      fetchSupabaseMovements(PAGE_SIZE).then(setRecentMovements).catch(setError);
      return result;
    },
    [user]
  );

  return {
    movements,
    loading,
    loadingMore,
    hasMore,
    loadMoreMovements,
    refreshMovements,
    error,
    addMovement,
    revertMovement: revert,
  };
}
