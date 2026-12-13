import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { db } from './firebase/config';
import type { ConteoFisico, CountItem, CountScope } from '../types/operations';
import { INVENTORY_SCHEMA_VERSION, generateOperationId } from './inventoryTransactionService';
import { DATA_BACKEND, getSupabaseClient } from './supabase/client';

function formatCountCode(seq: number): string {
  return `CF-${String(seq).padStart(6, '0')}`;
}

export function subscribePhysicalCounts(
  onData: (counts: ConteoFisico[]) => void,
  onError?: (err: Error) => void,
  firestoreInstance: Firestore = db
) {
  const q = query(collection(firestoreInstance, 'conteos'), orderBy('fechaCreacion', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConteoFisico, 'id'>) })));
    },
    (err) => {
      console.error('Error suscribiendo a conteos físicos:', err);
      onError?.(err);
    }
  );
}

/**
 * Crea una nueva sesión de conteo físico. NUNCA modifica el stock del depósito.
 */
export async function createCountSession(
  params: {
    alcance: CountScope;
    filtroValor?: string;
    modoCiego: boolean;
    items: CountItem[];
    observaciones?: string;
  },
  firestoreInstance: Firestore = db
): Promise<{ id: string; codigo: string }> {
  if (!params.items.length) {
    throw new Error('Seleccioná al menos un producto para iniciar el conteo.');
  }
  if (DATA_BACKEND === 'supabase') {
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

  const counterRef = doc(firestoreInstance, 'contadores', 'logistica');
  const countRef = doc(collection(firestoreInstance, 'conteos'));

  return await runTransaction(firestoreInstance, async (transaction) => {
    const counterDoc = await transaction.get(counterRef);
    const currentSeq = counterDoc.exists() ? Number(counterDoc.data().conteoSeq || 0) : 0;
    const nextSeq = currentSeq + 1;
    const codigo = formatCountCode(nextSeq);

    transaction.set(counterRef, { conteoSeq: nextSeq }, { merge: true });

    transaction.set(countRef, {
      codigo,
      alcance: params.alcance,
      filtroValor: params.filtroValor || '',
      modoCiego: params.modoCiego,
      estado: 'en_curso',
      items: params.items,
      observaciones: params.observaciones?.trim() || '',
      fechaInicioMs: Date.now(),
      fechaCreacion: serverTimestamp(),
      fechaActualizacion: serverTimestamp(),
    });

    return { id: countRef.id, codigo };
  });
}

/**
 * Guarda el avance de un conteo físico sin modificar existencias.
 */
export async function saveCountProgress(
  countId: string,
  items: CountItem[],
  estado: 'en_curso' | 'finalizado' | 'cancelado' = 'en_curso',
  firestoreInstance: Firestore = db
): Promise<void> {
  if (DATA_BACKEND === 'supabase') {
    const { error } = await getSupabaseClient().rpc('rpc_save_count_progress', {
      p_count_id: countId,
      p_items: items,
      p_estado: estado,
    });
    if (error) throw new Error(error.message || 'No se pudo guardar el avance del conteo.');
    return;
  }
  const payload: Record<string, any> = {
    items,
    estado,
    fechaActualizacion: serverTimestamp(),
  };
  if (estado === 'finalizado') {
    payload.fechaFinalizacion = serverTimestamp();
  }
  await updateDoc(doc(firestoreInstance, 'conteos', countId), payload);
}

/**
 * Concilia atómicamente un producto de un conteo finalizado usando el motor transaccional
 * (crea movimiento auditable + actualiza productos.cantidad + marca ítem conciliado).
 */
export async function reconcileCountItem(
  params: {
    countId: string;
    productoId: string;
    cantidadFisicaConfirmada: number;
    motivo?: string;
    operationId?: string;
    userEmail: string;
  },
  firestoreInstance: Firestore = db
): Promise<string> {
  if (params.cantidadFisicaConfirmada < 0 || Number.isNaN(params.cantidadFisicaConfirmada)) {
    throw new Error('La cantidad física confirmada debe ser 0 o mayor.');
  }

  const opId = params.operationId?.trim() || generateOperationId('conc');
  if (DATA_BACKEND === 'supabase') {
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
  const countRef = doc(firestoreInstance, 'conteos', params.countId);
  const prodRef = doc(firestoreInstance, 'productos', params.productoId);
  const movRef = doc(firestoreInstance, 'movimientos', opId);

  return await runTransaction(firestoreInstance, async (transaction) => {
    const [countDoc, prodDoc, movDoc] = await Promise.all([
      transaction.get(countRef),
      transaction.get(prodRef),
      transaction.get(movRef),
    ]);

    if (movDoc.exists()) {
      return opId; // Idempotente
    }
    if (!countDoc.exists()) throw new Error('La sesión de conteo no existe.');
    if (!prodDoc.exists()) throw new Error('El producto no existe.');

    const countData = countDoc.data() as ConteoFisico;
    const prodData = prodDoc.data();

    if (prodData.archivado || prodData.unificadoEnId) {
      throw new Error('No se puede conciliar un producto archivado o unificado.');
    }

    const stockActual = typeof prodData.cantidad === 'number' ? prodData.cantidad : Number(prodData.cantidad) || 0;
    const diff = params.cantidadFisicaConfirmada - stockActual;

    const updatedItems = (countData.items || []).map((it) => {
      if (it.productoId !== params.productoId) return it;
      return {
        ...it,
        cantidadFisica: params.cantidadFisicaConfirmada,
        conciliado: true,
        movimientoConciliacionId: diff !== 0 ? opId : 'sin_diferencia',
      };
    });

    const allReconciled = updatedItems.every(
      (it) => it.conciliado || it.cantidadFisica === null || it.cantidadFisica === it.stockTeoricoInicio
    );

    if (diff !== 0) {
      transaction.update(prodRef, {
        cantidad: params.cantidadFisicaConfirmada,
        ultimoMovimientoId: opId,
        schemaVersion: INVENTORY_SCHEMA_VERSION,
        fechaEdicion: serverTimestamp(),
        usuarioEdicion: params.userEmail,
      });

      transaction.set(movRef, {
        productoId: params.productoId,
        productoNombre: prodData.nombre || 'Producto',
        tipo: diff > 0 ? 'ajuste_positivo' : 'ajuste_negativo',
        cantidad: Math.abs(diff),
        stockAnterior: stockActual,
        stockPosterior: params.cantidadFisicaConfirmada,
        nota: `Conciliación conteo ${countData.codigo}${params.motivo?.trim() ? ` — ${params.motivo.trim()}` : ''}`,
        operationId: opId,
        schemaVersion: INVENTORY_SCHEMA_VERSION,
        fecha: serverTimestamp(),
        usuario: params.userEmail,
      });
    }

    transaction.update(countRef, {
      items: updatedItems,
      estado: allReconciled ? 'conciliado' : countData.estado,
      fechaActualizacion: serverTimestamp(),
    });

    return opId;
  });
}
