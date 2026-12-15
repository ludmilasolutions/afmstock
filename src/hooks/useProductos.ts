import { useState, useEffect, useCallback } from 'react';
import type { MergeProductsParams, Producto, ProductoInput } from '@/types/product';
import { getSupabaseClient } from '@/services/supabase/client';
import {
  subscribeSupabaseProducts,
  executeSupabaseStockMovement,
  updateSupabaseProductMetadata,
  setSupabaseProductArchived,
} from '@/services/supabase/inventorySupabaseService';
import { useAuth } from '@/context/AuthContext';

export function useProductos() {
  const { user } = useAuth();
  const [products, setProducts] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const userId = user?.uid ?? null;

  useEffect(() => {
    if (!userId) {
      setProducts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = subscribeSupabaseProducts(
      (items) => {
        setProducts(items);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, [userId]);

  const addProduct = useCallback(
    async (input: ProductoInput) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      const supabase = getSupabaseClient();
      const id = crypto.randomUUID();
      const { error: err } = await supabase.rpc('rpc_create_product_with_stock', {
        p_operation_id: `create_${id}`,
        p_id: id,
        p_codigo: input.codigo || '',
        p_nombre: input.nombre,
        p_marca: input.marca || '',
        p_categoria: input.categoria || '',
        p_sector: input.sector || '',
        p_cantidad: Number(input.cantidad) || 0,
        p_stock_minimo: Number(input.stockMinimo) || 5,
        p_usuario: email,
      });
      if (err) throw new Error(err.message);
      return id;
    },
    [user]
  );

  const editProduct = useCallback(async (id: string, input: Partial<ProductoInput>) => {
    await updateSupabaseProductMetadata(id, input);
  }, []);

  const adjustStock = useCallback(
    async (productId: string, newStock: number, motivo: string, operationId?: string) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      const current = products.find((p) => p.id === productId);
      const diff = newStock - (current?.cantidad ?? 0);
      if (diff === 0) return;
      await executeSupabaseStockMovement({
        operationId: operationId || `adj_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
        productoId: productId,
        tipo: diff > 0 ? 'ajuste_positivo' : 'ajuste_negativo',
        cantidad: Math.abs(diff),
        nota: motivo,
        usuario: email,
      });
    },
    [user, products]
  );

  const archive = useCallback(async (productId: string) => {
    await setSupabaseProductArchived(productId, true);
  }, []);

  const restore = useCallback(async (productId: string) => {
    await setSupabaseProductArchived(productId, false);
  }, []);

  const merge = useCallback(
    async (params: Omit<MergeProductsParams, 'userEmail'>) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      const opId = params.operationId || `merge_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
      const { error: err } = await getSupabaseClient().rpc('rpc_merge_products', {
        p_operation_id: opId,
        p_primary_id: params.primaryId,
        p_secondary_id: params.secondaryId,
        p_final_qty: params.finalStock ?? 0,
        p_motivo: params.motivo || '',
        p_usuario: email,
      });
      if (err) throw new Error(err.message);
      return opId;
    },
    [user]
  );

  return {
    products,
    loading,
    error,
    addProduct,
    editProduct,
    adjustStock,
    archiveProduct: archive,
    restoreProduct: restore,
    mergeProducts: merge,
  };
}
