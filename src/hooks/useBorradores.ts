import { useState, useEffect, useCallback } from 'react';
import type { Borrador } from '@/types/draft';
import { useAuth } from '@/context/AuthContext';
import { getSupabaseClient } from '@/services/supabase/client';
import { processSupabaseDraft } from '@/services/supabase/inventorySupabaseService';

export function useBorradores() {
  const { user } = useAuth();
  const [drafts, setDrafts] = useState<Borrador[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const userId = user?.uid ?? null;

  useEffect(() => {
    if (!userId) {
      setDrafts([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const supabase = getSupabaseClient();
    supabase
      .from('borradores')
      .select('id, texto, procesado, created_at')
      .order('created_at', { ascending: false })
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (err) setError(new Error(err.message));
        setDrafts(
          (data || []).map((r: any) => ({
            id: r.id,
            texto: r.texto,
            procesado: r.procesado,
            fecha: r.created_at,
          }))
        );
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const createDraft = useCallback(
    async (text: string) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      const id = crypto.randomUUID();
      const texto = text.trim();
      if (!texto) throw new Error('Escribí una nota antes de guardarla.');
      const { error: err } = await getSupabaseClient()
        .from('borradores')
        .insert({ id, texto, procesado: false });
      if (err) throw new Error('No se pudo guardar la nota rápida.');
      setDrafts((current) => [
        { id, texto, procesado: false, fecha: new Date().toISOString(), usuario: email },
        ...current,
      ]);
      return id;
    },
    [user]
  );

  const removeDraft = useCallback(async (id: string) => {
    const { error: err } = await getSupabaseClient().from('borradores').delete().eq('id', id);
    if (err) throw new Error('No se pudo eliminar la nota rápida.');
    setDrafts((current) => current.filter((draft) => draft.id !== id));
  }, []);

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
      const operationId = await processSupabaseDraft({ ...params, usuario: email });
      setDrafts((current) =>
        current.map((draft) =>
          draft.id === params.draftId
            ? {
                ...draft,
                procesado: true,
                operationId,
                movimientoId: operationId,
                fechaProcesado: new Date().toISOString(),
              }
            : draft
        )
      );
      return operationId;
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
