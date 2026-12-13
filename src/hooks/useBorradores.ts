import { useState, useEffect, useCallback } from 'react';
import { Borrador } from '@/types/draft';
import {
  subscribeDrafts,
  addDraft,
  deleteDraft,
  processDraftToStock,
} from '@/services/draftsService';
import { useAuth } from '@/context/AuthContext';
import { DATA_BACKEND, getSupabaseClient } from '@/services/supabase/client';

export function useBorradores() {
  const { user } = useAuth();
  const [drafts, setDrafts] = useState<Borrador[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!user) {
      setDrafts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    if (DATA_BACKEND === 'supabase') {
      const supabase = getSupabaseClient();
      supabase
        .from('borradores')
        .select('*')
        .order('created_at', { ascending: false })
        .then(({ data, error: err }) => {
          if (err) setError(new Error(err.message));
          setDrafts((data || []).map((r: any) => ({ id: r.id, texto: r.texto, procesado: r.procesado, fecha: r.created_at })));
          setLoading(false);
        });
      return;
    }

    const unsubscribe = subscribeDrafts(
      (items) => {
        setDrafts(items);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [user]);

  const createDraft = useCallback(
    async (text: string) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      return await addDraft(text, email);
    },
    [user]
  );

  const removeDraft = useCallback(
    async (id: string) => {
      return await deleteDraft(id);
    },
    []
  );

  const processDraft = useCallback(
    async (params: {
      draftId: string;
      productId: string;
      tipo: 'entrada' | 'salida';
      cantidad: number;
      reason?: string;
      operationId?: string;
    }) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      return await processDraftToStock({ ...params, userEmail: email });
    },
    [user]
  );

  return {
    drafts,
    loading,
    error,
    createDraft,
    removeDraft,
    processDraft,
  };
}
