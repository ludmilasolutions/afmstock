import { getSupabaseClient } from './client';
import type { Producto, ProductoInput } from '@/types/product';
import type { Movimiento } from '@/types/movement';
import type { BoxItem } from '@/types/logistics';

export function mapRowToProducto(row: any): Producto {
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

export function mapRowToMovimiento(row: any): Movimiento {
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

export interface MovementPageCursor {
  createdAt: string;
  id: string;
}

function quotePostgrestValue(val: string): string {
  return `"${val.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export async function fetchSupabaseMovements(
  limitCount = 250,
  beforeCursor?: string | MovementPageCursor
): Promise<Movimiento[]> {
  const supabase = getSupabaseClient();
  let q = supabase
    .from('movimientos')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limitCount);

  if (typeof beforeCursor === 'string' && beforeCursor) {
    q = q.lt('created_at', beforeCursor);
  } else if (beforeCursor && typeof beforeCursor === 'object' && beforeCursor.createdAt && beforeCursor.id) {
    const ts = quotePostgrestValue(beforeCursor.createdAt);
    const id = quotePostgrestValue(beforeCursor.id);
    q = q.or(`created_at.lt.${ts},and(created_at.eq.${ts},id.lt.${id})`);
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
  const operationId = crypto.randomUUID();
  const { data, error } = await supabase.rpc('rpc_create_box', {
    p_items: params.items,
    p_observaciones: params.observaciones || '',
    p_as_draft: Boolean(params.asDraft),
    p_operation_id: operationId,
  });
  if (error) throw new Error(error.message);
  return data as { id: string; codigo: string };
}

export async function cancelSupabaseBox(params: {
  boxId: string;
  boxVersion: number;
  motivo?: string;
}): Promise<{ boxId: string; estado: 'cancelada'; idempotent: boolean }> {
  const supabase = getSupabaseClient();
  // A stable key for this box version makes a network retry safe.
  const operationId = `cancel_${params.boxId}_${params.boxVersion}`;
  const { data, error } = await supabase.rpc('rpc_cancel_box', {
    p_operation_id: operationId,
    p_box_id: params.boxId,
    p_motivo: params.motivo || '',
  });
  if (error) {
    if (error.code === '42501') throw new Error('No tenés permiso para cancelar esta caja.');
    if (error.code === 'P0002') throw new Error('La caja ya no existe. Actualizá la pantalla.');
    if (error.code === '55000') throw new Error(error.message);
    throw new Error('No se pudo cancelar la caja. Actualizá la pantalla y volvé a intentarlo.');
  }
  if (!data?.ok || data.boxId !== params.boxId || data.estado !== 'cancelada') {
    throw new Error('La respuesta de cancelación no fue válida. Actualizá la pantalla.');
  }
  return { boxId: data.boxId, estado: data.estado, idempotent: data.idempotent === true };
}

export async function createSupabaseTransfer(params: { cajaIds: string[]; observaciones?: string }) {
  const supabase = getSupabaseClient();
  const operationId = crypto.randomUUID();
  const { data, error } = await supabase.rpc('rpc_create_transfer', {
    p_operation_id: operationId,
    p_caja_ids: params.cajaIds,
    p_observaciones: params.observaciones || '',
    p_usuario: 'ferreteriacarnevale@gmail.com',
  });
  if (error) throw new Error(error.message || 'No se pudo crear el traslado.');
  if (!data?.id || !data?.codigo) throw new Error('La respuesta del traslado no fue válida.');
  return { id: data.id as string, codigo: data.codigo as string };
}

export async function processSupabaseDraft(params: {
  draftId: string;
  productId: string;
  tipo: 'entrada' | 'salida';
  cantidad: number;
  reason?: string;
  operationId?: string;
  usuario?: string;
}): Promise<string> {
  const supabase = getSupabaseClient();
  const operationId = params.operationId || `draft_process_${params.draftId}`;
  const { data, error } = await supabase.rpc('rpc_process_draft_to_stock', {
    p_operation_id: operationId,
    p_draft_id: params.draftId,
    p_producto_id: params.productId,
    p_tipo: params.tipo,
    p_cantidad: params.cantidad,
    p_nota: params.reason || '',
    p_usuario: params.usuario || 'ferreteriacarnevale@gmail.com',
  });
  if (error) throw new Error(error.message || 'No se pudo procesar el borrador.');
  return String(data?.operationId || operationId);
}

export async function updateSupabaseProductMetadata(id: string, input: Partial<ProductoInput>) {
  const supabase = getSupabaseClient();
  const payload: Record<string, unknown> = {};
  const fields: [keyof ProductoInput, string][] = [
    ['codigo', 'codigo'], ['nombre', 'nombre'], ['marca', 'marca'], ['categoria', 'categoria'],
    ['ubicacion', 'ubicacion'], ['sector', 'sector'], ['proveedor', 'proveedor'], ['notas', 'notas'],
  ];
  for (const [source, target] of fields) if (input[source] !== undefined) payload[target] = input[source];
  if (input.stockMinimo !== undefined) payload.stock_minimo = Number(input.stockMinimo);
  const { data, error } = await supabase.rpc('rpc_update_product_metadata', {
    p_operation_id: crypto.randomUUID(),
    p_producto_id: id,
    p_payload: payload,
  });
  if (error) {
    if (error.code === '23505') throw new Error('El código ingresado ya pertenece a otro producto.');
    throw new Error(error.message || 'No se pudieron guardar los cambios del producto.');
  }
  return data;
}

export async function setSupabaseProductArchived(id: string, archived: boolean) {
  const { data, error } = await getSupabaseClient().rpc('rpc_set_product_archived', {
    p_operation_id: crypto.randomUUID(),
    p_producto_id: id,
    p_archivado: archived,
  });
  if (error) {
    if (error.code === '55000') throw new Error(error.message);
    throw new Error(error.message || 'No se pudo actualizar el estado del producto.');
  }
  if (!data?.id || data.archivado !== archived) throw new Error('La respuesta de archivado no fue válida.');
  return data;
}

export async function updateSupabaseBox(params: { boxId: string; expectedVersion: number; items: BoxItem[]; observaciones?: string; motivo?: string }) {
  const { data, error } = await getSupabaseClient().rpc('rpc_update_box', {
    p_operation_id: crypto.randomUUID(),
    p_box_id: params.boxId,
    p_expected_version: params.expectedVersion,
    p_items: params.items,
    p_observaciones: params.observaciones || '',
    p_motivo: params.motivo || '',
  });
  if (error) {
    if (error.code === '40001') throw new Error('La caja cambió. Actualizá la pantalla antes de editarla.');
    throw new Error(error.message || 'No se pudo guardar la caja.');
  }
  return data;
}

export async function transitionSupabaseBoxToPrepared(boxId: string, motivo?: string) {
  const { error } = await getSupabaseClient().rpc('rpc_transition_box', {
    p_operation_id: crypto.randomUUID(),
    p_box_id: boxId,
    p_estado: 'preparada',
    p_motivo: motivo || '',
  });
  if (error) throw new Error(error.message || 'No se pudo actualizar el estado de la caja.');
}

export async function recordSupabaseBoxPrint(boxId: string, version: number) {
  const { error } = await getSupabaseClient().rpc('rpc_record_box_print', { p_box_id: boxId, p_version: version });
  if (error) throw new Error('No se pudo registrar la solicitud de impresión.');
}

export type ReceiptAction = 'leave_pending' | 'cancel';
export type ReceiptContext = { boxId: string; codigo: string; blockedReason: string | null };

export async function getReceiptContext(movementId: string): Promise<ReceiptContext | null> {
  const { data, error } = await getSupabaseClient().rpc('rpc_receipt_context', { p_movimiento_id: movementId });
  if (error) throw new Error(error.message || 'No se pudo verificar la caja.');
  if (data === null) return null;
  if (!data?.boxId || !data.codigo || !(data.blockedReason === null || typeof data.blockedReason === 'string')) {
    throw new Error('No se pudo verificar la relación entre la caja y el movimiento.');
  }
  return data;
}

export async function revertSupabaseMovement(params: {
  operationId: string;
  movimientoId: string;
  motivo?: string;
  usuario?: string;
  boxAction?: ReceiptAction;
}): Promise<string> {
  const supabase = getSupabaseClient();
  const args = {
    p_operation_id: params.operationId,
    p_movimiento_id: params.movimientoId,
    p_motivo: params.motivo || '',
  };
  const { data, error } = params.boxAction
    ? await supabase.rpc('rpc_revert_box_receipt', { ...args, p_box_action: params.boxAction })
    : await supabase.rpc('rpc_revert_movement', args);
  if (error) throw new Error(error.message);
  if (data !== params.operationId) throw new Error('No se pudo confirmar la reversión. Actualizá el historial.');
  return data;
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

export interface MultiDirectIncomeItemResult {
  productoId: string;
  productoNombre: string;
  productoCodigo: string;
  productoMarca?: string;
  cantidad: number;
  stockAnterior: number;
  stockPosterior: number;
  movimientoId: string;
}

export interface MultiDirectIncomeResponse {
  id: string;
  codigo: string;
  itemCount: number;
  totalUnits: number;
  results: MultiDirectIncomeItemResult[];
  idempotent: boolean;
}

export async function confirmSupabaseMultiDirectIncome(params: {
  operationId: string;
  items: { productoId: string; cantidad: number }[];
  observaciones?: string;
  usuario?: string;
}): Promise<MultiDirectIncomeResponse> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('rpc_confirm_multi_direct_income', {
    p_operation_id: params.operationId,
    p_items: params.items.map((item) => ({
      productoId: item.productoId,
      cantidad: item.cantidad,
    })),
    p_observaciones: params.observaciones || '',
    p_usuario: params.usuario || 'ferreteriacarnevale@gmail.com',
  });
  if (error) {
    if (error.code === '42501') throw new Error('No tenés permiso para registrar ingresos.');
    if (error.code === '23505') throw new Error('Este código de operación ya fue utilizado con otros datos.');
    throw new Error(error.message || 'No se pudo confirmar el ingreso directo.');
  }
  if (!data?.id || !data?.codigo || !Array.isArray(data?.results)) {
    throw new Error('La respuesta del servidor no fue válida. Verificá los movimientos antes de reintentar.');
  }
  return {
    id: String(data.id),
    codigo: String(data.codigo),
    itemCount: Number(data.itemCount) || data.results.length,
    totalUnits: Number(data.totalUnits) || 0,
    results: data.results.map((r: any) => ({
      productoId: String(r.productoId),
      productoNombre: String(r.productoNombre || ''),
      productoCodigo: String(r.productoCodigo || ''),
      productoMarca: r.productoMarca ? String(r.productoMarca) : undefined,
      cantidad: Number(r.cantidad) || 0,
      stockAnterior: Number(r.stockAnterior) || 0,
      stockPosterior: Number(r.stockPosterior) || 0,
      movimientoId: String(r.movimientoId || ''),
    })),
    idempotent: data.idempotent === true,
  };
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
