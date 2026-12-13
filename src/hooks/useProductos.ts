import { useState, useEffect, useCallback } from 'react';
import { Producto, ProductoInput } from '@/types/product';
import {
  subscribeProducts,
  createProduct,
  updateProduct,
  adjustProductStock,
  archiveProduct,
  restoreProduct,
  mergeProducts,
} from '@/services/productsService';
import { MergeProductsParams } from '@/services/inventoryTransactionService';
import { DATA_BACKEND } from '@/services/supabase/client';
import {
  subscribeSupabaseProducts,
  executeSupabaseStockMovement,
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
    if (DATA_BACKEND === 'supabase') {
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
    }

    const unsubscribe = subscribeProducts(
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
      return await createProduct(input, email);
    },
    [user]
  );

  const editProduct = useCallback(
    async (id: string, input: Partial<ProductoInput>) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      return await updateProduct(id, input, email);
    },
    [user]
  );

  const adjustStock = useCallback(
    async (productId: string, newStock: number, motivo: string, operationId?: string) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      if (DATA_BACKEND === 'supabase') {
        const current = products.find((p) => p.id === productId);
        const diff = newStock - (current?.cantidad ?? 0);
        if (diff === 0) return;
        await executeSupabaseStockMovement({
          operationId: operationId || `adj_${Date.now()}`,
          productoId: productId,
          tipo: diff > 0 ? 'ajuste_positivo' : 'ajuste_negativo',
          cantidad: Math.abs(diff),
          nota: motivo,
          usuario: email,
        });
        return;
      }
      return await adjustProductStock(productId, newStock, motivo, email, undefined, operationId);
    },
    [user, products]
  );

  const archive = useCallback(
    async (productId: string) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      return await archiveProduct(productId, email);
    },
    [user]
  );

  const restore = useCallback(
    async (productId: string) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      return await restoreProduct(productId, email);
    },
    [user]
  );

  const merge = useCallback(
    async (params: Omit<MergeProductsParams, 'userEmail'>) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      return await mergeProducts({ ...params, userEmail: email });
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
