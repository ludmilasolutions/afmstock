import {
  collection,
  query,
  orderBy,
  limit,
  startAfter,
  getDocs,
  onSnapshot,
  QueryDocumentSnapshot,
  DocumentData,
  Firestore,
} from 'firebase/firestore';
import { db } from './firebase/config';
import { Movimiento, MovimientoInput } from '@/types/movement';
import {
  executeStockMovement,
  executeRevertMovement,
} from './inventoryTransactionService';

export function mapDocToMovimiento(id: string, data: Record<string, any>): Movimiento {
  return {
    id,
    productoId: String(data.productoId || ''),
    productoNombre: String(data.productoNombre || 'Desconocido'),
    tipo: data.tipo || 'entrada',
    cantidad: typeof data.cantidad === 'number' ? data.cantidad : Number(data.cantidad) || 0,
    nota: data.nota ? String(data.nota) : undefined,
    fecha: data.fecha,
    usuario: data.usuario ? String(data.usuario) : undefined,
    schemaVersion: typeof data.schemaVersion === 'number' ? data.schemaVersion : undefined,
    operationId: data.operationId ? String(data.operationId) : undefined,
    stockAnterior: typeof data.stockAnterior === 'number' ? data.stockAnterior : undefined,
    stockPosterior: typeof data.stockPosterior === 'number' ? data.stockPosterior : undefined,
    movimientoOriginalId: data.movimientoOriginalId ? String(data.movimientoOriginalId) : undefined,
    revertido: data.revertido === true,
    revertidoPorId: data.revertidoPorId ? String(data.revertidoPorId) : undefined,
    motivo: data.motivo ? String(data.motivo) : undefined,
    borradorId: data.borradorId ? String(data.borradorId) : undefined,
  };
}

export function subscribeMovements(
  onData: (movements: Movimiento[], lastDoc: QueryDocumentSnapshot<DocumentData> | null) => void,
  onError?: (error: Error) => void,
  firestoreInstance: Firestore = db,
  maxItems = 250
) {
  const q = query(collection(firestoreInstance, 'movimientos'), orderBy('fecha', 'desc'), limit(maxItems));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapDocToMovimiento(d.id, d.data()));
      const lastDoc = snapshot.docs.length > 0 ? snapshot.docs[snapshot.docs.length - 1] : null;
      onData(items, lastDoc);
    },
    (err) => {
      console.error('Error suscribiendo a movimientos:', err);
      onError?.(err);
    }
  );
}

/**
 * Carga paginada bajo demanda de movimientos anteriores mediante cursor Firestore (startAfter).
 * Permite consultar, filtrar, revertir y exportar historial antiguo sin suscripciones ilimitadas.
 */
export async function fetchOlderMovements(
  lastDoc: QueryDocumentSnapshot<DocumentData>,
  pageSize = 250,
  firestoreInstance: Firestore = db
): Promise<{ items: Movimiento[]; lastDoc: QueryDocumentSnapshot<DocumentData> | null; hasMore: boolean }> {
  const q = query(
    collection(firestoreInstance, 'movimientos'),
    orderBy('fecha', 'desc'),
    startAfter(lastDoc),
    limit(pageSize)
  );
  const snap = await getDocs(q);
  const items = snap.docs.map((d) => mapDocToMovimiento(d.id, d.data()));
  const nextLast = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
  return {
    items,
    lastDoc: nextLast,
    hasMore: snap.docs.length === pageSize,
  };
}

/**
 * Registra un movimiento (entrada o salida) delegando al motor central transaccional e idempotente.
 */
export async function recordMovement(
  input: MovimientoInput,
  userEmail: string,
  firestoreInstance: Firestore = db
): Promise<string> {
  return await executeStockMovement(
    {
      productoId: input.productoId,
      tipo: input.tipo,
      cantidad: input.cantidad,
      nota: input.nota,
      operationId: input.operationId,
      userEmail,
    },
    firestoreInstance
  );
}

/**
 * Revierte un movimiento generando un movimiento compensatorio inmutable (sin borrar el original).
 */
export async function revertMovement(
  movement: Movimiento,
  firestoreInstance: Firestore = db,
  motivo?: string,
  userEmail = 'ferreteriacarnevale@gmail.com',
  operationId?: string
): Promise<string> {
  return await executeRevertMovement(
    { movement, motivo, userEmail, operationId },
    firestoreInstance
  );
}
