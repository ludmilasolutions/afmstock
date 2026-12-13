import { doc, onSnapshot, setDoc, updateDoc, writeBatch, serverTimestamp, type Firestore } from 'firebase/firestore';
import { db } from './firebase/config';
import { DATA_BACKEND, getSupabaseClient } from './supabase/client';
import { DEFAULT_DEPOSITO_CONFIG, type DepositoConfig, type SectorConfig } from '../types/operations';

const CONFIG_DOC_PATH = ['configuracion', 'deposito'] as const;

export function subscribeDepositoConfig(
  onData: (config: DepositoConfig) => void,
  firestoreInstance: Firestore = db
) {
  const ref = doc(firestoreInstance, CONFIG_DOC_PATH[0], CONFIG_DOC_PATH[1]);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_DEPOSITO_CONFIG);
        return;
      }
      const data = snap.data();
      const sectores: SectorConfig[] =
        Array.isArray(data.sectores) && data.sectores.length === 3
          ? data.sectores
          : DEFAULT_DEPOSITO_CONFIG.sectores;
      onData({
        sectores,
        diasCajaPendienteAlerta: Number(data.diasCajaPendienteAlerta) || DEFAULT_DEPOSITO_CONFIG.diasCajaPendienteAlerta,
        diasBorradorAntiguoAlerta:
          Number(data.diasBorradorAntiguoAlerta) || DEFAULT_DEPOSITO_CONFIG.diasBorradorAntiguoAlerta,
        stockBajoDefecto: Number(data.stockBajoDefecto) || DEFAULT_DEPOSITO_CONFIG.stockBajoDefecto,
      });
    },
    () => {
      onData(DEFAULT_DEPOSITO_CONFIG);
    }
  );
}

export async function saveDepositoConfig(
  config: DepositoConfig,
  firestoreInstance: Firestore = db
): Promise<void> {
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

  if (DATA_BACKEND === 'supabase') {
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
    return;
  }

  await setDoc(
    doc(firestoreInstance, CONFIG_DOC_PATH[0], CONFIG_DOC_PATH[1]),
    {
      ...normalized,
      fechaActualizacion: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function assignProductSector(
  productId: string,
  sectorId: string,
  userEmail: string,
  firestoreInstance: Firestore = db
): Promise<void> {
  if (DATA_BACKEND === 'supabase') {
    const { error } = await getSupabaseClient()
      .from('productos')
      .update({ sector: sectorId || '', usuario_edicion: userEmail, updated_at: new Date().toISOString() })
      .eq('id', productId);
    if (error) throw new Error(error.message);
    return;
  }
  await updateDoc(doc(firestoreInstance, 'productos', productId), {
    sector: sectorId || '',
    fechaEdicion: serverTimestamp(),
    usuarioEdicion: userEmail,
  });
}

export async function bulkAssignSector(
  productIds: string[],
  sectorId: string,
  userEmail: string,
  firestoreInstance: Firestore = db
): Promise<number> {
  if (!productIds.length) return 0;
  if (DATA_BACKEND === 'supabase') {
    const { error } = await getSupabaseClient()
      .from('productos')
      .update({ sector: sectorId || '', usuario_edicion: userEmail, updated_at: new Date().toISOString() })
      .in('id', productIds);
    if (error) throw new Error(error.message);
    return productIds.length;
  }
  // Firestore writeBatch soporta hasta 500 operaciones; dividimos en bloques de 400
  let updated = 0;
  for (let i = 0; i < productIds.length; i += 400) {
    const chunk = productIds.slice(i, i + 400);
    const batch = writeBatch(firestoreInstance);
    chunk.forEach((id) => {
      batch.update(doc(firestoreInstance, 'productos', id), {
        sector: sectorId || '',
        fechaEdicion: serverTimestamp(),
        usuarioEdicion: userEmail,
      });
    });
    await batch.commit();
    updated += chunk.length;
  }
  return updated;
}
