import type { CountItem, CountScope } from '../types/operations';
import { getSupabaseClient } from './supabase/client';

/**
 * Crea una nueva sesión de conteo físico. NUNCA modifica el stock del depósito.
 */
export async function createCountSession(params: {
  alcance: CountScope;
  filtroValor?: string;
  modoCiego: boolean;
  items: CountItem[];
  observaciones?: string;
}): Promise<{ id: string; codigo: string }> {
  if (!params.items.length) {
    throw new Error('Seleccioná al menos un producto para iniciar el conteo.');
  }
  const { data, error } = await getSupabaseClient().rpc('rpc_create_count_session', {
    p_operation_id: crypto.randomUUID(),
    p_alcance: params.alcance,
    p_filtro_valor: params.filtroValor || '',
    p_modo_ciego: params.modoCiego,
    p_items: params.items,
    p_observaciones: params.observaciones?.trim() || '',
  });
  if (error) throw new Error(error.message || 'No se pudo crear el conteo.');
  if (!data?.id || !data?.codigo) throw new Error('La respuesta del conteo no fue válida.');
  return { id: data.id, codigo: data.codigo };
}

/**
 * Guarda el avance de un conteo físico sin modificar existencias.
 */
export async function saveCountProgress(
  countId: string,
  items: CountItem[],
  estado: 'en_curso' | 'finalizado' | 'cancelado' = 'en_curso'
): Promise<void> {
  const { error } = await getSupabaseClient().rpc('rpc_save_count_progress', {
    p_count_id: countId,
    p_items: items,
    p_estado: estado,
  });
  if (error) throw new Error(error.message || 'No se pudo guardar el avance del conteo.');
}

/**
 * Concilia atómicamente un producto de un conteo finalizado usando la RPC transaccional.
 */
export async function reconcileCountItem(params: {
  countId: string;
  productoId: string;
  cantidadFisicaConfirmada: number;
  motivo?: string;
  operationId?: string;
  userEmail: string;
}): Promise<string> {
  if (params.cantidadFisicaConfirmada < 0 || Number.isNaN(params.cantidadFisicaConfirmada)) {
    throw new Error('La cantidad física confirmada debe ser 0 o mayor.');
  }
  const supabaseOpId = params.operationId?.trim() || crypto.randomUUID();
  const { data, error } = await getSupabaseClient().rpc('rpc_reconcile_count_item', {
    p_operation_id: supabaseOpId,
    p_count_id: params.countId,
    p_producto_id: params.productoId,
    p_cantidad_fisica: params.cantidadFisicaConfirmada,
    p_motivo: params.motivo || '',
    p_usuario: params.userEmail,
  });
  if (error) throw new Error(error.message || 'No se pudo conciliar el producto.');
  return String(data || supabaseOpId);
}
