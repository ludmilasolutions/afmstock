import { getSupabaseClient } from './supabase/client';
import type { HistorialItem } from '@/types/history';
import type { Movimiento } from '@/types/movement';

function toTimestampMs(fecha: any): number {
  if (!fecha) return 0;
  if (typeof fecha === 'number') return fecha;
  if (typeof fecha === 'string') {
    const parsed = Date.parse(fecha);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function mapSupabaseHistorialRow(row: Record<string, any>): HistorialItem {
  const cambios = row.cambios && typeof row.cambios === 'object' ? row.cambios : {};
  return {
    id: String(row.id),
    productoId: String(row.producto_id || cambios.productoId || ''),
    productoNombre: cambios.productoNombre,
    tipo: row.tipo || cambios.tipo || 'edicion',
    datosAnteriores: cambios.datosAnteriores,
    datosNuevos:
      cambios.datosNuevos ??
      (cambios.payload && typeof cambios.payload === 'object' ? cambios.payload : undefined),
    cantidadAnterior: cambios.cantidadAnterior,
    cantidadNueva: cambios.cantidadNueva,
    motivo: cambios.motivo,
    usuario: row.usuario || cambios.usuario,
    fecha: row.created_at || cambios.fecha,
  };
}

function mapSupabaseMovimientoRow(row: Record<string, any>): Movimiento {
  return {
    id: String(row.id),
    productoId: String(row.producto_id || ''),
    productoNombre: String(row.producto_nombre || ''),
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

export async function getProductMovements(
  productId: string,
  cachedMovements?: Movimiento[]
): Promise<Movimiento[]> {
  if (cachedMovements && cachedMovements.length > 0) {
    const filtered = cachedMovements.filter((m) => m.productoId === productId);
    if (filtered.length > 0) {
      return filtered.sort((a, b) => toTimestampMs(b.fecha) - toTimestampMs(a.fecha));
    }
  }

  const { data, error } = await getSupabaseClient()
    .from('movimientos')
    .select('*')
    .eq('producto_id', productId)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    throw new Error(error.message || 'No se pudieron consultar los movimientos del producto.');
  }
  return (data || []).map(mapSupabaseMovimientoRow);
}

export async function getProductEdits(productId: string): Promise<HistorialItem[]> {
  const { data, error } = await getSupabaseClient()
    .from('historial_ediciones')
    .select('*')
    .eq('producto_id', productId)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    throw new Error(error.message || 'No se pudo consultar el historial de cambios.');
  }
  return (data || []).map(mapSupabaseHistorialRow);
}
