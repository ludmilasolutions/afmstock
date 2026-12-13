import { getSupabaseClient } from './client';
import type { Producto } from '@/types/product';
import type { Movimiento } from '@/types/movement';
import type { BoxItem } from '@/types/logistics';

function mapRowToProducto(row: any): Producto {
  return {
    id: row.id,
    codigo: row.codigo || '',
    nombre: row.nombre || 'Sin nombre',
    marca: row.marca || undefined,
    categoria: row.categoria || undefined,
    ubicacion: row.ubicacion || undefined,
    sector: row.sector || undefined,
    cantidad: Number(row.cantidad) || 0,
    stockMinimo: Number(row.stock_minimo) || 5,
    proveedor: row.proveedor || undefined,
    notas: row.notas || undefined,
    archivado: row.archivado === true,
    unificadoEnId: row.unificado_en_id || undefined,
    aliases: Array.isArray(row.aliases) ? row.aliases : undefined,
    codigosAlternativos: Array.isArray(row.codigos_alternativos) ? row.codigos_alternativos : undefined,
    fotos: Array.isArray(row.fotos) ? row.fotos : undefined,
    ultimoMovimientoId: row.ultimo_movimiento_id || undefined,
  };
}

function mapRowToMovimiento(row: any): Movimiento {
  return {
    id: row.id,
    productoId: row.producto_id,
    productoNombre: row.producto_nombre,
    tipo: row.tipo,
    cantidad: Number(row.cantidad) || 0,
    stockAnterior: Number(row.stock_anterior) || 0,
    stockPosterior: Number(row.stock_posterior) || 0,
    nota: row.nota || undefined,
    revertido: row.revertido === true,
    revertidoPorId: row.revertido_por_id || undefined,
    operationId: row.operation_id || undefined,
    usuario: row.usuario || undefined,
    fecha: row.created_at,
  };
}

export async function fetchSupabaseProducts(): Promise<Producto[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.from('productos').select('*').order('nombre', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []).map(mapRowToProducto);
}

export function subscribeSupabaseProducts(
  onChange: (products: Producto[]) => void,
  onError?: (err: Error) => void
) {
  const supabase = getSupabaseClient();
  let currentList: Producto[] = [];

  fetchSupabaseProducts()
    .then((items) => {
      currentList = items;
      onChange(currentList);
    })
    .catch((err) => {
      console.error('Error cargando productos desde Supabase:', err);
      onError?.(err instanceof Error ? err : new Error(String(err)));
    });

  const channel = supabase
    .channel('afm-productos-rt')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'productos' }, (payload) => {
      if (payload.eventType === 'INSERT' && payload.new) {
        const added = mapRowToProducto(payload.new);
        currentList = [...currentList.filter((p) => p.id !== added.id), added].sort((a, b) =>
          (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' })
        );
        onChange(currentList);
      } else if (payload.eventType === 'UPDATE' && payload.new) {
        const updated = mapRowToProducto(payload.new);
        currentList = currentList.map((p) => (p.id === updated.id ? updated : p));
        onChange(currentList);
      } else if (payload.eventType === 'DELETE' && payload.old?.id) {
        currentList = currentList.filter((p) => p.id !== payload.old.id);
        onChange(currentList);
      }
    })
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function fetchSupabaseMovements(limitCount = 250, beforeIso?: string): Promise<Movimiento[]> {
  const supabase = getSupabaseClient();
  let q = supabase
    .from('movimientos')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limitCount);
  if (beforeIso) {
    q = q.lt('created_at', beforeIso);
  }
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data || []).map(mapRowToMovimiento);
}

export async function executeSupabaseStockMovement(params: {
  operationId: string;
  productoId: string;
  tipo: string;
  cantidad: number;
  nota?: string;
  usuario?: string;
}): Promise<string> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('rpc_execute_stock_movement', {
    p_operation_id: params.operationId,
    p_producto_id: params.productoId,
    p_tipo: params.tipo,
    p_cantidad: params.cantidad,
    p_nota: params.nota || '',
    p_usuario: params.usuario || 'ferreteriacarnevale@gmail.com',
  });
  if (error) throw new Error(error.message);
  return String(data || params.operationId);
}

export async function createSupabaseBox(params: {
  items: Omit<BoxItem, 'cantidadRecibida'>[];
  observaciones?: string;
  asDraft?: boolean;
}): Promise<{ id: string; codigo: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('rpc_create_box', {
    p_items: params.items,
    p_observaciones: params.observaciones || '',
    p_as_draft: Boolean(params.asDraft),
  });
  if (error) throw new Error(error.message);
  return data as { id: string; codigo: string };
}

export async function revertSupabaseMovement(params: {
  operationId: string;
  movimientoId: string;
  motivo?: string;
  usuario?: string;
}): Promise<string> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('rpc_revert_movement', {
    p_operation_id: params.operationId,
    p_movimiento_id: params.movimientoId,
    p_motivo: params.motivo || '',
    p_usuario: params.usuario || 'ferreteriacarnevale@gmail.com',
  });
  if (error) throw new Error(error.message);
  return String(data || params.operationId);
}

export async function receiveSupabaseBoxItems(params: {
  operationId: string;
  boxId: string;
  expectedVersion: number;
  quantitiesByProductId: Record<string, number>;
  nota?: string;
  usuario?: string;
}): Promise<string> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('rpc_receive_box_items', {
    p_operation_id: params.operationId,
    p_box_id: params.boxId,
    p_expected_version: params.expectedVersion,
    p_quantities: params.quantitiesByProductId,
    p_nota: params.nota || '',
    p_usuario: params.usuario || 'ferreteriacarnevale@gmail.com',
  });
  if (error) throw new Error(error.message);
  return String(data || params.operationId);
}

export async function confirmSupabaseMultiWithdrawal(params: {
  operationId: string;
  items: { productoId: string; productoNombre: string; productoCodigo: string; cantidad: number }[];
  observaciones?: string;
  usuario?: string;
}): Promise<{ id: string; codigo: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('rpc_confirm_multi_withdrawal', {
    p_operation_id: params.operationId,
    p_items: params.items,
    p_observaciones: params.observaciones || '',
    p_usuario: params.usuario || 'ferreteriacarnevale@gmail.com',
  });
  if (error) throw new Error(error.message);
  return data as { id: string; codigo: string };
}

export async function reconcileSupabaseCountItem(params: {
  operationId: string;
  countId: string;
  productoId: string;
  cantidadFisica: number;
  motivo?: string;
  usuario?: string;
}): Promise<string> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('rpc_reconcile_count_item', {
    p_operation_id: params.operationId,
    p_count_id: params.countId,
    p_producto_id: params.productoId,
    p_cantidad_fisica: params.cantidadFisica,
    p_motivo: params.motivo || '',
    p_usuario: params.usuario || 'ferreteriacarnevale@gmail.com',
  });
  if (error) throw new Error(error.message);
  return String(data || params.operationId);
}

export async function uploadProductPhotoToSupabase(productId: string, file: File): Promise<string> {
  const supabase = getSupabaseClient();
  const ext = file.name.split('.').pop() || 'webp';
  const filePath = `${productId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('product-photos').upload(filePath, file, {
    upsert: false,
    contentType: file.type,
  });
  if (error) throw new Error(error.message);
  return filePath;
}
