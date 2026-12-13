import {
  collection,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Firestore,
} from 'firebase/firestore';
import { db } from './firebase/config';
import {
  CajaLogistica,
  BoxItem,
  BoxStatus,
  TrasladoLogistico,
  RetiroMultiple,
  RetiroItem,
  MAX_ITEMS_PER_ATOMIC_OP,
  MAX_ITEMS_PER_BOX,
} from '@/types/logistics';
import { generateOperationId, INVENTORY_SCHEMA_VERSION } from './inventoryTransactionService';

function formatSeqCode(prefix: string, num: number): string {
  return `${prefix}-${String(num).padStart(6, '0')}`;
}

export function subscribeBoxes(
  onData: (boxes: CajaLogistica[]) => void,
  onError?: (err: Error) => void,
  firestoreInstance: Firestore = db
) {
  const q = query(collection(firestoreInstance, 'cajas'), orderBy('fechaCreacion', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CajaLogistica, 'id'>) })));
    },
    (err) => {
      console.error('Error suscribiendo a cajas:', err);
      onError?.(err);
    }
  );
}

export function subscribeTransfers(
  onData: (transfers: TrasladoLogistico[]) => void,
  onError?: (err: Error) => void,
  firestoreInstance: Firestore = db
) {
  const q = query(collection(firestoreInstance, 'traslados'), orderBy('fechaCreacion', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TrasladoLogistico, 'id'>) })));
    },
    (err) => {
      console.error('Error suscribiendo a traslados:', err);
      onError?.(err);
    }
  );
}

export function subscribeWithdrawals(
  onData: (withdrawals: RetiroMultiple[]) => void,
  onError?: (err: Error) => void,
  firestoreInstance: Firestore = db
) {
  const q = query(collection(firestoreInstance, 'retiros'), orderBy('fechaCreacion', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RetiroMultiple, 'id'>) })));
    },
    (err) => {
      console.error('Error suscribiendo a retiros:', err);
      onError?.(err);
    }
  );
}

/**
 * Crea una nueva caja con código secuencial único (C-000001) vía contador transaccional.
 * NUNCA modifica el stock del depósito.
 */
export async function createBox(
  params: {
    items: Omit<BoxItem, 'cantidadRecibida'>[];
    observaciones?: string;
    asDraft?: boolean;
  },
  firestoreInstance: Firestore = db
): Promise<{ id: string; codigo: string }> {
  if (!params.items.length) {
    throw new Error('Agregá al menos un producto a la caja.');
  }
  if (params.items.length > MAX_ITEMS_PER_BOX) {
    throw new Error(`Una caja puede tener hasta ${MAX_ITEMS_PER_BOX} productos distintos.`);
  }
  for (const it of params.items) {
    if (!it.productoId || !it.cantidadEsperada || it.cantidadEsperada <= 0) {
      throw new Error(`Cantidad inválida para "${it.productoNombre}".`);
    }
  }

  const counterRef = doc(firestoreInstance, 'contadores', 'logistica');
  const boxRef = doc(collection(firestoreInstance, 'cajas'));
  const estado: BoxStatus = params.asDraft ? 'borrador' : 'preparada';

  return await runTransaction(firestoreInstance, async (transaction) => {
    const counterDoc = await transaction.get(counterRef);
    const currentSeq = counterDoc.exists() ? Number(counterDoc.data().cajaSeq || 0) : 0;
    const nextSeq = currentSeq + 1;
    const codigo = formatSeqCode('C', nextSeq);

    transaction.set(
      counterRef,
      {
        cajaSeq: nextSeq,
        trasladoSeq: counterDoc.exists() ? Number(counterDoc.data().trasladoSeq || 0) : 0,
        retiroSeq: counterDoc.exists() ? Number(counterDoc.data().retiroSeq || 0) : 0,
      },
      { merge: true }
    );

    const normalizedItems: BoxItem[] = params.items.map((it) => ({
      productoId: it.productoId,
      productoNombre: it.productoNombre,
      productoCodigo: it.productoCodigo || '',
      ...(it.productoMarca ? { productoMarca: it.productoMarca } : {}),
      cantidadEsperada: it.cantidadEsperada,
      cantidadRecibida: 0,
    }));

    transaction.set(boxRef, {
      codigo,
      estado,
      version: 1,
      items: normalizedItems,
      observaciones: params.observaciones?.trim() || '',
      fechaCreacion: serverTimestamp(),
      fechaActualizacion: serverTimestamp(),
      historialEventos: [
        {
          tipo: 'creacion',
          fecha: new Date().toISOString(),
          detalle: `Caja ${codigo} creada (${estado}) con ${normalizedItems.length} productos.`,
          version: 1,
        },
      ],
    });

    return { id: boxRef.id, codigo };
  });
}

/**
 * Edita el contenido de una caja pendiente sin modificar el stock del depósito.
 * Impide bajar `cantidadEsperada` por debajo de lo ya recibido.
 */
export async function updateBoxItems(
  params: {
    boxId: string;
    items: BoxItem[];
    observaciones?: string;
    motivo?: string;
  },
  firestoreInstance: Firestore = db
): Promise<void> {
  if (!params.items.length) {
    throw new Error('La caja debe tener al menos un producto.');
  }
  if (params.items.length > MAX_ITEMS_PER_ATOMIC_OP) {
    throw new Error(`Máximo ${MAX_ITEMS_PER_ATOMIC_OP} productos por caja.`);
  }

  const boxRef = doc(firestoreInstance, 'cajas', params.boxId);

  await runTransaction(firestoreInstance, async (transaction) => {
    const boxDoc = await transaction.get(boxRef);
    if (!boxDoc.exists()) throw new Error('La caja no existe.');
    const data = boxDoc.data() as CajaLogistica;

    if (data.estado === 'recibida_completa' || data.estado === 'cancelada') {
      throw new Error('No se puede editar una caja ya completada o cancelada.');
    }

    for (const item of params.items) {
      if (item.cantidadEsperada < item.cantidadRecibida) {
        throw new Error(
          `No podés bajar "${item.productoNombre}" a ${item.cantidadEsperada} porque ya se recibieron ${item.cantidadRecibida} unidades.`
        );
      }
      if (item.cantidadEsperada <= 0) {
        throw new Error(`Cantidad inválida para "${item.productoNombre}".`);
      }
    }

    const nextVersion = (data.version || 1) + 1;
    const prevEvents = Array.isArray(data.historialEventos) ? data.historialEventos.slice(-19) : [];
    const allReceived = params.items.every((i) => i.cantidadRecibida >= i.cantidadEsperada);
    const nextEstado: BoxStatus = allReceived && data.estado === 'recibida_parcial' ? 'recibida_completa' : data.estado;

    transaction.update(boxRef, {
      items: params.items,
      observaciones: params.observaciones !== undefined ? params.observaciones.trim() : data.observaciones || '',
      version: nextVersion,
      estado: nextEstado,
      fechaActualizacion: serverTimestamp(),
      historialEventos: [
        ...prevEvents,
        {
          tipo: 'edicion',
          fecha: new Date().toISOString(),
          detalle: params.motivo?.trim() || `Contenido actualizado (v${nextVersion}).`,
          version: nextVersion,
        },
      ],
    });
  });
}

/**
 * Cambia el estado logístico de una caja respetando la máquina de estados.
 * Nunca modifica stock.
 */
export async function transitionBoxStatus(
  boxId: string,
  targetStatus: 'preparada' | 'en_traslado' | 'cancelada',
  motivo?: string,
  firestoreInstance: Firestore = db
): Promise<void> {
  const boxRef = doc(firestoreInstance, 'cajas', boxId);

  await runTransaction(firestoreInstance, async (transaction) => {
    const boxDoc = await transaction.get(boxRef);
    if (!boxDoc.exists()) throw new Error('La caja no existe.');
    const data = boxDoc.data() as CajaLogistica;

    if (data.estado === 'recibida_completa' || data.estado === 'cancelada') {
      throw new Error(`La caja ya se encuentra ${data.estado}.`);
    }

    const totalRecibido = (data.items || []).reduce((acc, i) => acc + (i.cantidadRecibida || 0), 0);
    if (targetStatus === 'cancelada' && totalRecibido > 0) {
      throw new Error(
        'Esta caja ya tiene unidades recibidas. Para cerrar faltantes, editá las cantidades pendientes al valor ya recibido.'
      );
    }

    const prevEvents = Array.isArray(data.historialEventos) ? data.historialEventos.slice(-19) : [];
    transaction.update(boxRef, {
      estado: targetStatus,
      fechaActualizacion: serverTimestamp(),
      historialEventos: [
        ...prevEvents,
        {
          tipo: targetStatus === 'cancelada' ? 'cancelacion' : 'estado',
          fecha: new Date().toISOString(),
          detalle: motivo?.trim() || `Estado cambiado a ${targetStatus}.`,
          version: data.version || 1,
        },
      ],
    });
  });
}

/**
 * Registra solicitud de impresión del comprobante (NO modifica stock ni estado logístico).
 */
export async function recordBoxPrintRequest(
  boxId: string,
  version: number,
  firestoreInstance: Firestore = db
): Promise<void> {
  const boxRef = doc(firestoreInstance, 'cajas', boxId);
  await runTransaction(firestoreInstance, async (transaction) => {
    const boxDoc = await transaction.get(boxRef);
    if (!boxDoc.exists()) return;
    const data = boxDoc.data() as CajaLogistica;
    const prevEvents = Array.isArray(data.historialEventos) ? data.historialEventos.slice(-19) : [];
    transaction.update(boxRef, {
      ultimaVersionImpresa: version,
      historialEventos: [
        ...prevEvents,
        {
          tipo: 'impresion_solicitada',
          fecha: new Date().toISOString(),
          detalle: `Comprobante solicitado para impresión (v${version}).`,
          version,
        },
      ],
    });
  });
}

/**
 * Agrupa varias cajas preparadas en un traslado (T-000001). No modifica stock.
 */
export async function createTransfer(
  params: { cajaIds: string[]; observaciones?: string },
  firestoreInstance: Firestore = db
): Promise<{ id: string; codigo: string }> {
  if (!params.cajaIds.length) throw new Error('Seleccioná al menos una caja para trasladar.');

  const counterRef = doc(firestoreInstance, 'contadores', 'logistica');
  const transferRef = doc(collection(firestoreInstance, 'traslados'));

  return await runTransaction(firestoreInstance, async (transaction) => {
    const counterDoc = await transaction.get(counterRef);
    const boxRefs = params.cajaIds.map((id) => doc(firestoreInstance, 'cajas', id));
    const boxDocs = await Promise.all(boxRefs.map((ref) => transaction.get(ref)));

    const cajaCodigos: string[] = [];
    for (const bd of boxDocs) {
      if (!bd.exists()) throw new Error('Una de las cajas seleccionadas no existe.');
      const d = bd.data() as CajaLogistica;
      if (d.estado !== 'preparada' && d.estado !== 'borrador') {
        throw new Error(`La caja ${d.codigo} no está disponible para traslado (estado: ${d.estado}).`);
      }
      cajaCodigos.push(d.codigo);
    }

    const nextSeq = (counterDoc.exists() ? Number(counterDoc.data().trasladoSeq || 0) : 0) + 1;
    const codigo = formatSeqCode('T', nextSeq);

    transaction.set(
      counterRef,
      {
        cajaSeq: counterDoc.exists() ? Number(counterDoc.data().cajaSeq || 0) : 0,
        trasladoSeq: nextSeq,
        retiroSeq: counterDoc.exists() ? Number(counterDoc.data().retiroSeq || 0) : 0,
      },
      { merge: true }
    );

    transaction.set(transferRef, {
      codigo,
      cajaIds: params.cajaIds,
      cajaCodigos,
      estado: 'en_traslado',
      observaciones: params.observaciones?.trim() || '',
      fechaCreacion: serverTimestamp(),
    });

    boxDocs.forEach((bd, idx) => {
      const d = bd.data() as CajaLogistica;
      const prevEvents = Array.isArray(d.historialEventos) ? d.historialEventos.slice(-19) : [];
      transaction.update(boxRefs[idx], {
        estado: 'en_traslado',
        trasladoId: transferRef.id,
        trasladoCodigo: codigo,
        fechaActualizacion: serverTimestamp(),
        historialEventos: [
          ...prevEvents,
          {
            tipo: 'estado',
            fecha: new Date().toISOString(),
            detalle: `Incluida en traslado ${codigo}.`,
            version: d.version || 1,
          },
        ],
      });
    });

    return { id: transferRef.id, codigo };
  });
}

/**
 * Confirma recepción física completa o parcial de una caja.
 * Actualiza stock y crea movimientos individuales atómicamente (compatible con getAfter()).
 * Si supera MAX_ITEMS_PER_ATOMIC_OP (5 ítems por límite de 20 lecturas en Firestore Rules),
 * procesa en bloques atómicos secuenciales, idempotentes y recuperables.
 */
export async function receiveBoxItems(
  params: {
    boxId: string;
    expectedVersion: number;
    quantitiesByProductId: Record<string, number>;
    sectorByProductId?: Record<string, string>;
    nota?: string;
    operationId?: string;
    userEmail: string;
  },
  firestoreInstance: Firestore = db
): Promise<string> {
  const baseOpId = params.operationId?.trim() || generateOperationId('rec');
  const allEntries = Object.entries(params.quantitiesByProductId).filter(([, qty]) => qty > 0);
  if (allEntries.length === 0) {
    throw new Error('Ingresá al menos una cantidad mayor a 0 para recibir.');
  }

  // Dividir en bloques seguros de hasta MAX_ITEMS_PER_ATOMIC_OP (5) ítems
  const chunks: Array<Array<[string, number]>> = [];
  for (let i = 0; i < allEntries.length; i += MAX_ITEMS_PER_ATOMIC_OP) {
    chunks.push(allEntries.slice(i, i + MAX_ITEMS_PER_ATOMIC_OP));
  }

  const boxRef = doc(firestoreInstance, 'cajas', params.boxId);

  for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
    const entries = chunks[chunkIdx];
    const opId = chunks.length === 1 ? baseOpId : `${baseOpId}_b${chunkIdx}`;
    const firstMovRef = doc(firestoreInstance, 'movimientos', `${opId}_0`);

    await runTransaction(firestoreInstance, async (transaction) => {
      const [boxDoc, firstMovDoc] = await Promise.all([
        transaction.get(boxRef),
        transaction.get(firstMovRef),
      ]);

      if (firstMovDoc.exists()) {
        return; // Idempotente: este bloque ya fue confirmado
      }

      if (!boxDoc.exists()) throw new Error('La caja no existe.');
      const boxData = boxDoc.data() as CajaLogistica;

      if (boxData.estado === 'cancelada' || boxData.estado === 'recibida_completa') {
        throw new Error(`No se puede recibir una caja en estado "${boxData.estado}".`);
      }

      if ((boxData.version || 1) !== params.expectedVersion) {
        throw new Error('La caja fue modificada por otro dispositivo. Revisá el contenido actualizado antes de recibir.');
      }

      const prodRefs = entries.map(([prodId]) => doc(firestoreInstance, 'productos', prodId));
      const prodDocs = await Promise.all(prodRefs.map((r) => transaction.get(r)));

      const updatedItems = boxData.items.map((item) => ({ ...item }));
      const createdMovIds: string[] = [];

      entries.forEach(([prodId, qty], idx) => {
        const boxItem = updatedItems.find((i) => i.productoId === prodId);
        if (!boxItem) throw new Error(`El producto ${prodId} no pertenece a esta caja.`);

        const pendiente = boxItem.cantidadEsperada - boxItem.cantidadRecibida;
        if (qty > pendiente) {
          throw new Error(
            `No podés recibir ${qty} u. de "${boxItem.productoNombre}": solo quedan ${pendiente} pendientes.`
          );
        }

        const prodDoc = prodDocs[idx];
        if (!prodDoc.exists()) {
          throw new Error(`El producto "${boxItem.productoNombre}" no existe en el catálogo.`);
        }
        const prodData = prodDoc.data();
        if (prodData.unificadoEnId) {
          throw new Error(
            `"${boxItem.productoNombre}" fue unificado en otro producto. Editá la caja para actualizar el artículo antes de recibir.`
          );
        }
        if (prodData.archivado === true) {
          throw new Error(`"${boxItem.productoNombre}" está archivado. Restauralo antes de recibir.`);
        }

        const stockActual = typeof prodData.cantidad === 'number' ? prodData.cantidad : Number(prodData.cantidad) || 0;
        const nuevoStock = stockActual + qty;
        const movId = `${opId}_${idx}`;
        createdMovIds.push(movId);

        const prodUpdate: Record<string, any> = {
          cantidad: nuevoStock,
          ultimoMovimientoId: movId,
          schemaVersion: INVENTORY_SCHEMA_VERSION,
          fechaEdicion: serverTimestamp(),
          usuarioEdicion: params.userEmail,
        };
        if (params.sectorByProductId?.[prodId]) {
          prodUpdate.sector = params.sectorByProductId[prodId];
        }

        transaction.update(prodRefs[idx], prodUpdate);

        transaction.set(doc(firestoreInstance, 'movimientos', movId), {
          productoId: prodId,
          productoNombre: prodData.nombre || boxItem.productoNombre,
          tipo: 'entrada',
          cantidad: qty,
          stockAnterior: stockActual,
          stockPosterior: nuevoStock,
          nota: `Recepción caja ${boxData.codigo}${params.nota?.trim() ? ` — ${params.nota.trim()}` : ''}`,
          operationId: movId,
          schemaVersion: INVENTORY_SCHEMA_VERSION,
          fecha: serverTimestamp(),
          usuario: params.userEmail,
        });

        boxItem.cantidadRecibida += qty;
      });

      const isComplete = updatedItems.every((i) => i.cantidadRecibida >= i.cantidadEsperada);
      const nextEstado: BoxStatus = isComplete ? 'recibida_completa' : 'recibida_parcial';
      const prevEvents = Array.isArray(boxData.historialEventos) ? boxData.historialEventos.slice(-19) : [];

      transaction.update(boxRef, {
        items: updatedItems,
        estado: nextEstado,
        ultimaRecepcionMovimientoIds: createdMovIds,
        fechaActualizacion: serverTimestamp(),
        historialEventos: [
          ...prevEvents,
          {
            tipo: 'recepcion',
            fecha: new Date().toISOString(),
            detalle: `Recepción ${isComplete ? 'completa' : 'parcial'} confirmada (${entries.length} artículos${chunks.length > 1 ? `, bloque ${chunkIdx + 1}/${chunks.length}` : ''}).`,
            version: boxData.version || 1,
          },
        ],
      });
    });
  }

  return baseOpId;
}

/**
 * Confirma un retiro múltiple del depósito (tipo carrito) de forma 100% atómica e idempotente.
 */
export async function confirmMultiWithdrawal(
  params: {
    items: RetiroItem[];
    observaciones?: string;
    operationId?: string;
    userEmail: string;
  },
  firestoreInstance: Firestore = db
): Promise<{ id: string; codigo: string }> {
  if (!params.items.length) throw new Error('Agregá al menos un producto al retiro.');
  if (params.items.length > MAX_ITEMS_PER_BOX) {
    throw new Error(`Máximo ${MAX_ITEMS_PER_BOX} productos por retiro.`);
  }

  const baseOpId = params.operationId?.trim() || generateOperationId('ret');
  const chunks: RetiroItem[][] = [];
  for (let i = 0; i < params.items.length; i += MAX_ITEMS_PER_ATOMIC_OP) {
    chunks.push(params.items.slice(i, i + MAX_ITEMS_PER_ATOMIC_OP));
  }

  let firstResult: { id: string; codigo: string } | null = null;

  for (let chunkIdx = 0; chunkIdx < chunks.length; chunkIdx++) {
    const chunkItems = chunks[chunkIdx];
    const opId = chunks.length === 1 ? baseOpId : `${baseOpId}_b${chunkIdx}`;
    const counterRef = doc(firestoreInstance, 'contadores', 'logistica');
    const retiroRef = doc(firestoreInstance, 'retiros', opId);

    const res = await runTransaction(firestoreInstance, async (transaction) => {
      const [counterDoc, existingRetiro] = await Promise.all([
        transaction.get(counterRef),
        transaction.get(retiroRef),
      ]);

      if (existingRetiro.exists()) {
        return { id: opId, codigo: String(existingRetiro.data().codigo || opId) };
      }

      const prodRefs = chunkItems.map((i) => doc(firestoreInstance, 'productos', i.productoId));
      const prodDocs = await Promise.all(prodRefs.map((r) => transaction.get(r)));

      const nextSeq = (counterDoc.exists() ? Number(counterDoc.data().retiroSeq || 0) : 0) + 1;
      const codigo = formatSeqCode('R', nextSeq);
      const movIds: string[] = [];

      const validated = chunkItems.map((item, idx) => {
        if (item.cantidad <= 0) throw new Error(`Cantidad inválida para "${item.productoNombre}".`);
        const pDoc = prodDocs[idx];
        if (!pDoc.exists()) throw new Error(`El producto "${item.productoNombre}" no existe.`);
        const pData = pDoc.data();
        if (pData.archivado === true || pData.unificadoEnId) {
          throw new Error(`"${item.productoNombre}" está archivado o unificado y no puede retirarse.`);
        }
        const stockActual = typeof pData.cantidad === 'number' ? pData.cantidad : Number(pData.cantidad) || 0;
        if (stockActual < item.cantidad) {
          throw new Error(
            `Stock insuficiente de "${pData.nombre}". Disponible: ${stockActual}, solicitado: ${item.cantidad}.`
          );
        }
        return { item, pData, stockActual, ref: prodRefs[idx] };
      });

      transaction.set(
        counterRef,
        {
          cajaSeq: counterDoc.exists() ? Number(counterDoc.data().cajaSeq || 0) : 0,
          trasladoSeq: counterDoc.exists() ? Number(counterDoc.data().trasladoSeq || 0) : 0,
          retiroSeq: nextSeq,
        },
        { merge: true }
      );

      validated.forEach(({ item, pData, stockActual, ref }, idx) => {
        const movId = `${opId}_${idx}`;
        movIds.push(movId);
        const nuevoStock = stockActual - item.cantidad;

        transaction.update(ref, {
          cantidad: nuevoStock,
          ultimoMovimientoId: movId,
          schemaVersion: INVENTORY_SCHEMA_VERSION,
          fechaEdicion: serverTimestamp(),
          usuarioEdicion: params.userEmail,
        });

        transaction.set(doc(firestoreInstance, 'movimientos', movId), {
          productoId: item.productoId,
          productoNombre: pData.nombre || item.productoNombre,
          tipo: 'salida',
          cantidad: item.cantidad,
          stockAnterior: stockActual,
          stockPosterior: nuevoStock,
          nota: `Retiro ${codigo}${params.observaciones?.trim() ? ` — ${params.observaciones.trim()}` : ''}`,
          operationId: movId,
          schemaVersion: INVENTORY_SCHEMA_VERSION,
          fecha: serverTimestamp(),
          usuario: params.userEmail,
        });
      });

      transaction.set(retiroRef, {
        codigo,
        estado: 'confirmado',
        items: chunkItems,
        observaciones: params.observaciones?.trim() || '',
        operationId: opId,
        movimientoIds: movIds,
        fechaCreacion: serverTimestamp(),
      });

      return { id: opId, codigo };
    });

    if (!firstResult) firstResult = res;
  }

  return firstResult!;
}
