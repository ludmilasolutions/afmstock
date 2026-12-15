import { useState, useEffect, useCallback, useRef } from 'react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { Movimiento, MovimientoInput } from '@/types/movement';
import {
  subscribeMovements,
  fetchOlderMovements,
  recordMovement,
  revertMovement,
} from '@/services/movementsService';
import { DATA_BACKEND } from '@/services/supabase/client';
import {
  fetchSupabaseMovements,
  executeSupabaseStockMovement,
  revertSupabaseMovement,
  type ReceiptAction,
} from '@/services/supabase/inventorySupabaseService';
import { useAuth } from '@/context/AuthContext';

export function useMovimientos() {
  const { user } = useAuth();
  const [recentMovements, setRecentMovements] = useState<Movimiento[]>([]);
  const [olderMovements, setOlderMovements] = useState<Movimiento[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const cursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  useEffect(() => {
    if (!user) {
      setRecentMovements([]);
      setOlderMovements([]);
      cursorRef.current = null;
      setHasMore(false);
      setLoading(false);
      return;
    }

    setLoading(true);
    if (DATA_BACKEND === 'supabase') {
      fetchSupabaseMovements(250)
        .then((items) => {
          setRecentMovements(items);
          setHasMore(items.length >= 250);
          setLoading(false);
        })
        .catch((err) => {
          setError(err);
          setLoading(false);
        });
      return;
    }

    const unsubscribe = subscribeMovements(
      (items, lastDoc) => {
        setRecentMovements(items);
        if (!cursorRef.current && lastDoc) {
          cursorRef.current = lastDoc;
          setHasMore(items.length >= 250);
        }
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const loadMoreMovements = useCallback(async () => {
    if (!cursorRef.current || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetchOlderMovements(cursorRef.current, 250);
      if (res.lastDoc) cursorRef.current = res.lastDoc;
      setHasMore(res.hasMore);
      setOlderMovements((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...prev, ...res.items.filter((m) => !seen.has(m.id))];
      });
    } catch (err: any) {
      setError(err);
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore]);

  // Combinar recientes + paginados evitando duplicados
  const recentIds = new Set(recentMovements.map((m) => m.id));
  const movements = [...recentMovements, ...olderMovements.filter((m) => !recentIds.has(m.id))];

  const refreshMovements = useCallback(async () => {
    if (!user || DATA_BACKEND !== 'supabase') return;
    try {
      const items = await fetchSupabaseMovements(250);
      setRecentMovements(items);
      setHasMore(items.length >= 250);
    } catch (err: any) {
      setError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [user]);

  const addMovement = useCallback(
    async (input: MovimientoInput) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      if (DATA_BACKEND === 'supabase') {
        const res = await executeSupabaseStockMovement({
          operationId: input.operationId || `mov_${Date.now()}`,
          productoId: input.productoId,
          tipo: input.tipo,
          cantidad: input.cantidad,
          nota: input.nota,
          usuario: email,
        });
        refreshMovements().catch(() => {});
        return res;
      }
      return await recordMovement(input, email);
    },
    [user, refreshMovements]
  );

  const revert = useCallback(
    async (movement: Movimiento, motivo?: string, operationId?: string, boxAction?: ReceiptAction) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      if (DATA_BACKEND === 'supabase') {
        const result = await revertSupabaseMovement({
          operationId: operationId || crypto.randomUUID(),
          movimientoId: movement.id,
          motivo,
          usuario: email,
          boxAction,
        });
        setRecentMovements(current => current.map(item => item.id === movement.id
          ? { ...item, revertido: true, revertidoPorId: result } : item));
        // A failed refresh must not turn a committed reversal into a failed write.
        fetchSupabaseMovements(250).then(setRecentMovements).catch(setError);
        return result;
      }
      return await revertMovement(movement, undefined, motivo, email, operationId);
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
