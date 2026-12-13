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
      if (DATA_BACKEND === 'supabase') {
        const { getSupabaseClient } = await import('@/services/supabase/client');
        const supabase = getSupabaseClient();
        const id = crypto.randomUUID();
        const { error: err } = await supabase.rpc('rpc_create_product_with_stock', {
          p_operation_id: `create_${id}`,
          p_id: id,
          p_codigo: input.codigo || '',
          p_nombre: input.nombre,
          p_marca: input.marca || '',
          p_categoria: input.categoria || '',
          p_sector: (input as any).sector || '',
          p_cantidad: Number(input.cantidad) || 0,
          p_stock_minimo: Number(input.stockMinimo) || 5,
          p_usuario: email,
        });
        if (err) throw new Error(err.message);
        return id;
      }
      return await createProduct(input, email);
    },
    [user]
  );

  const editProduct = useCallback(
    async (id: string, input: Partial<ProductoInput>) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      if (DATA_BACKEND === 'supabase') {
        const { getSupabaseClient } = await import('@/services/supabase/client');
        const supabase = getSupabaseClient();
        const payload: Record<string, any> = { usuario_edicion: email, updated_at: new Date().toISOString() };
        if (input.nombre !== undefined) payload.nombre = input.nombre;
        if (input.codigo !== undefined) payload.codigo = input.codigo;
        if (input.marca !== undefined) payload.marca = input.marca;
        if (input.categoria !== undefined) payload.categoria = input.categoria;
        if (input.ubicacion !== undefined) payload.ubicacion = input.ubicacion;
        if ((input as any).sector !== undefined) payload.sector = (input as any).sector;
        if (input.stockMinimo !== undefined) payload.stock_minimo = Number(input.stockMinimo) || 5;
        if (input.proveedor !== undefined) payload.proveedor = input.proveedor;
        if (input.notas !== undefined) payload.notas = input.notas;
        const { error: err } = await supabase.from('productos').update(payload).eq('id', id);
        if (err) throw new Error(err.message);
        return;
      }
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
      if (DATA_BACKEND === 'supabase') {
        const { getSupabaseClient } = await import('@/services/supabase/client');
        const { error: err } = await getSupabaseClient()
          .from('productos')
          .update({ archivado: true, fecha_archivado: new Date().toISOString(), usuario_edicion: email })
          .eq('id', productId);
        if (err) throw new Error(err.message);
        return;
      }
      return await archiveProduct(productId, email);
    },
    [user]
  );

  const restore = useCallback(
    async (productId: string) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      if (DATA_BACKEND === 'supabase') {
        const { getSupabaseClient } = await import('@/services/supabase/client');
        const { error: err } = await getSupabaseClient()
          .from('productos')
          .update({ archivado: false, usuario_edicion: email })
          .eq('id', productId);
        if (err) throw new Error(err.message);
        return;
      }
      return await restoreProduct(productId, email);
    },
    [user]
  );

  const merge = useCallback(
    async (params: Omit<MergeProductsParams, 'userEmail'>) => {
      const email = user?.email || 'ferreteriacarnevale@gmail.com';
      if (DATA_BACKEND === 'supabase') {
        const { getSupabaseClient } = await import('@/services/supabase/client');
        const { error: err } = await getSupabaseClient().rpc('rpc_merge_products', {
          p_operation_id: params.operationId || `merge_${Date.now()}`,
          p_primary_id: params.primaryId,
          p_secondary_id: params.secondaryId,
          p_final_qty: (params as any).finalStock ?? (params as any).finalQuantity ?? 0,
          p_motivo: params.motivo || '',
          p_usuario: email,
        });
        if (err) throw new Error(err.message);
        return params.operationId || 'merged';
      }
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
