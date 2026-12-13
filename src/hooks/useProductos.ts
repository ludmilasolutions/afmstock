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
import { useAuth } from '@/context/AuthContext';

export function useProductos() {
  const { user } = useAuth();
  const [products, setProducts] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!user) {
      setProducts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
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
  }, [user]);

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
      return await adjustProductStock(productId, newStock, motivo, email, undefined, operationId);
    },
    [user]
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
