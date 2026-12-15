import { getSupabaseClient } from './supabase/client';
import type { DepositoConfig } from '../types/operations';

export async function saveDepositoConfig(config: DepositoConfig): Promise<void> {
  if (!Array.isArray(config.sectores) || config.sectores.length !== 3) {
    throw new Error('El depósito debe tener exactamente 3 sectores configurados.');
  }
  const normalized: DepositoConfig = {
    sectores: config.sectores.map((s, idx) => ({
      id: s.id,
      nombre: s.nombre.trim() || `Sector ${idx + 1}`,
    })),
    diasCajaPendienteAlerta: Math.max(1, Math.min(30, Number(config.diasCajaPendienteAlerta) || 3)),
    diasBorradorAntiguoAlerta: Math.max(1, Math.min(60, Number(config.diasBorradorAntiguoAlerta) || 5)),
    stockBajoDefecto: Math.max(1, Math.min(100, Number(config.stockBajoDefecto) || 5)),
  };

  const { error } = await getSupabaseClient()
    .from('deposito_config')
    .update({
      sectores: normalized.sectores,
      dias_caja_pendiente_alerta: normalized.diasCajaPendienteAlerta,
      dias_borrador_antiguo_alerta: normalized.diasBorradorAntiguoAlerta,
      stock_bajo_defecto: normalized.stockBajoDefecto,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 'deposito');
  if (error) throw new Error(error.message);
}

export async function assignProductSector(
  productId: string,
  sectorId: string,
  userEmail: string
): Promise<void> {
  const { error } = await getSupabaseClient()
    .from('productos')
    .update({ sector: sectorId || '', usuario_edicion: userEmail, updated_at: new Date().toISOString() })
    .eq('id', productId);
  if (error) throw new Error(error.message);
}

export async function bulkAssignSector(
  productIds: string[],
  sectorId: string,
  userEmail: string
): Promise<number> {
  if (!productIds.length) return 0;
  const { error } = await getSupabaseClient()
    .from('productos')
    .update({ sector: sectorId || '', usuario_edicion: userEmail, updated_at: new Date().toISOString() })
    .in('id', productIds);
  if (error) throw new Error(error.message);
  return productIds.length;
}
