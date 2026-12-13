import {
  collection,
  doc,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  deleteDoc,
  serverTimestamp,
  Firestore,
} from 'firebase/firestore';
import { db } from './firebase/config';
import { Borrador } from '@/types/draft';
import { executeProcessDraftToStock } from './inventoryTransactionService';

export function mapDocToBorrador(id: string, data: Record<string, any>): Borrador {
  return {
    id,
    texto: String(data.texto || ''),
    fecha: data.fecha,
    usuario: data.usuario ? String(data.usuario) : undefined,
    procesado: Boolean(data.procesado),
    fechaProcesado: data.fechaProcesado,
    movimientoId: data.movimientoId ? String(data.movimientoId) : undefined,
    operationId: data.operationId ? String(data.operationId) : undefined,
  };
}

export function subscribeDrafts(
  onData: (drafts: Borrador[]) => void,
  onError?: (error: Error) => void,
  firestoreInstance: Firestore = db
) {
  const q = query(collection(firestoreInstance, 'borradores'), orderBy('fecha', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapDocToBorrador(d.id, d.data()));
      onData(items);
    },
    (err) => {
      console.error('Error suscribiendo a borradores:', err);
      onError?.(err);
    }
  );
}

export async function addDraft(
  texto: string,
  userEmail: string,
  firestoreInstance: Firestore = db
): Promise<string> {
  const docRef = await addDoc(collection(firestoreInstance, 'borradores'), {
    texto: texto.trim(),
    fecha: serverTimestamp(),
    usuario: userEmail,
    procesado: false,
  });
  return docRef.id;
}

export async function deleteDraft(draftId: string, firestoreInstance: Firestore = db): Promise<void> {
  await deleteDoc(doc(firestoreInstance, 'borradores', draftId));
}

export interface ProcessDraftParams {
  draftId: string;
  productId: string;
  tipo: 'entrada' | 'salida';
  cantidad: number;
  reason?: string;
  operationId?: string;
  userEmail: string;
}

export async function processDraftToStock(
  params: ProcessDraftParams,
  firestoreInstance: Firestore = db
): Promise<string> {
  return await executeProcessDraftToStock(params, firestoreInstance);
}
