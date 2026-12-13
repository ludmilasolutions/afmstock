import {
  collection,
  doc,
  runTransaction,
  serverTimestamp,
  Firestore,
} from 'firebase/firestore';
import { db } from './firebase/config';
import { Movimiento } from '@/types/movement';

export const INVENTORY_SCHEMA_VERSION = 2;

export function generateOperationId(prefix = 'op'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now()}_${rand}`;
}

export interface StockMovementParams {
  productoId: string;
  tipo: 'entrada' | 'salida';
  cantidad: number;
  nota?: string;
  operationId?: string;
  userEmail: string;
}

export interface AdjustStockParams {
  productoId: string;
  newStock: number;
  motivo: string;
  operationId?: string;
  userEmail: string;
}

export interface RevertMovementParams {
  movement: Movimiento;
  motivo?: string;
  operationId?: string;
  userEmail: string;
}

export interface ProcessDraftTransactionParams {
  draftId: string;
  productId: string;
  tipo: 'entrada' | 'salida';
  cantidad: number;
  reason?: string;
  operationId?: string;
  userEmail: string;
}

/**
 * Registra una entrada o salida de forma atómica e idempotente.
 */
export async function executeStockMovement(
  params: StockMovementParams,
  firestoreInstance: Firestore = db
): Promise<string> {
  const { productoId, tipo, cantidad, nota, userEmail } = params;
  const opId = params.operationId?.trim() || generateOperationId('mov');

  if (typeof cantidad !== 'number' || isNaN(cantidad) || cantidad <= 0) {
    throw new Error('La cantidad debe ser un número mayor a 0.');
  }

  const prodRef = doc(firestoreInstance, 'productos', productoId);
  const movRef = doc(firestoreInstance, 'movimientos', opId);

  return await runTransaction(firestoreInstance, async (transaction) => {
    const [prodDoc, existingMovDoc] = await Promise.all([
      transaction.get(prodRef),
      transaction.get(movRef),
    ]);

    if (existingMovDoc.exists()) {
      const existing = existingMovDoc.data();
      if (
        existing.productoId === productoId &&
        existing.tipo === tipo &&
        existing.cantidad === cantidad
      ) {
        return opId;
      }
      throw new Error('Conflicto de operación: este identificador ya fue utilizado con otros datos.');
    }

    if (!prodDoc.exists()) {
      throw new Error('El producto seleccionado no existe.');
    }

    const prodData = prodDoc.data();
    if (prodData.archivado === true) {
      throw new Error('El producto está archivado. Restauralo antes de registrar movimientos.');
    }

    const stockActual = typeof prodData.cantidad === 'number' ? prodData.cantidad : Number(prodData.cantidad) || 0;

    if (tipo === 'salida' && stockActual < cantidad) {
      throw new Error(`Stock insuficiente. Disponible: ${stockActual} unidades.`);
    }

    const nuevoStock = tipo === 'entrada' ? stockActual + cantidad : stockActual - cantidad;

    transaction.update(prodRef, {
      cantidad: nuevoStock,
      ultimoMovimientoId: opId,
      schemaVersion: INVENTORY_SCHEMA_VERSION,
      fechaEdicion: serverTimestamp(),
      usuarioEdicion: userEmail,
    });

    transaction.set(movRef, {
      productoId,
      productoNombre: prodData.nombre || 'Sin nombre',
      tipo,
      cantidad,
      stockAnterior: stockActual,
      stockPosterior: nuevoStock,
      nota: nota?.trim() || '',
      operationId: opId,
      schemaVersion: INVENTORY_SCHEMA_VERSION,
      fecha: serverTimestamp(),
      usuario: userEmail,
    });

    return opId;
  });
}

/**
 * Ejecuta un ajuste manual de stock de forma atómica e idempotente.
 */
export async function executeAdjustStock(
  params: AdjustStockParams,
  firestoreInstance: Firestore = db
): Promise<string | null> {
  const { productoId, newStock, motivo, userEmail } = params;
  const opId = params.operationId?.trim() || generateOperationId('adj');

  if (typeof newStock !== 'number' || isNaN(newStock) || newStock < 0) {
    throw new Error('La cantidad de stock debe ser un número mayor o igual a 0.');
  }

  const prodRef = doc(firestoreInstance, 'productos', productoId);
  const movRef = doc(firestoreInstance, 'movimientos', opId);

  return await runTransaction(firestoreInstance, async (transaction) => {
    const [prodDoc, existingMovDoc] = await Promise.all([
      transaction.get(prodRef),
      transaction.get(movRef),
    ]);

    if (existingMovDoc.exists()) {
      const existing = existingMovDoc.data();
      if (existing.productoId === productoId && existing.stockPosterior === newStock) {
        return opId;
      }
      throw new Error('Conflicto de operación: este identificador de ajuste ya fue utilizado con otros datos.');
    }

    if (!prodDoc.exists()) {
      throw new Error('El producto no existe.');
    }

    const prodData = prodDoc.data();
    if (prodData.archivado === true) {
      throw new Error('El producto está archivado. Restauralo antes de ajustar existencias.');
    }

    const stockAnterior = typeof prodData.cantidad === 'number' ? prodData.cantidad : Number(prodData.cantidad) || 0;
    const diff = newStock - stockAnterior;
    const prodNombre = prodData.nombre || 'Sin nombre';
    const motivoLimpio = motivo.trim() || 'Ajuste manual de inventario';

    const historyRef = doc(collection(firestoreInstance, 'historialEdiciones'));
    transaction.set(historyRef, {
      productoId,
      productoNombre: prodNombre,
      tipo: 'ajuste',
      cantidadAnterior: stockAnterior,
      cantidadNueva: newStock,
      motivo: motivoLimpio,
      usuario: userEmail,
      fecha: serverTimestamp(),
    });

    if (diff === 0) {
      return null;
    }

    const tipoMov = diff > 0 ? 'ajuste_positivo' : 'ajuste_negativo';

    transaction.update(prodRef, {
      cantidad: newStock,
      ultimoMovimientoId: opId,
      schemaVersion: INVENTORY_SCHEMA_VERSION,
      fechaEdicion: serverTimestamp(),
      usuarioEdicion: userEmail,
    });

    transaction.set(movRef, {
      productoId,
      productoNombre: prodNombre,
      tipo: tipoMov,
      cantidad: Math.abs(diff),
      stockAnterior,
      stockPosterior: newStock,
      motivo: motivoLimpio,
      nota: `Ajuste manual (${stockAnterior} → ${newStock}): ${motivoLimpio}`,
      operationId: opId,
      schemaVersion: INVENTORY_SCHEMA_VERSION,
      fecha: serverTimestamp(),
      usuario: userEmail,
    });

    return opId;
  });
}

/**
 * Revierte un movimiento generando un movimiento compensatorio inmutable (sin borrar el original).
 */
export async function executeRevertMovement(
  params: RevertMovementParams,
  firestoreInstance: Firestore = db
): Promise<string> {
  const { movement, motivo, userEmail } = params;
  const revOpId = params.operationId?.trim() || generateOperationId('rev');

  if (movement.tipo === 'creacion') {
    throw new Error('No es posible revertir un movimiento de creación inicial.');
  }
  if (movement.tipo === 'reversion') {
    throw new Error('No es posible revertir una reversión.');
  }

  const prodRef = doc(firestoreInstance, 'productos', movement.productoId);
  const origMovRef = doc(firestoreInstance, 'movimientos', movement.id);
  const revMovRef = doc(firestoreInstance, 'movimientos', revOpId);

  return await runTransaction(firestoreInstance, async (transaction) => {
    const [prodDoc, origDoc, existingRevDoc] = await Promise.all([
      transaction.get(prodRef),
      transaction.get(origMovRef),
      transaction.get(revMovRef),
    ]);

    if (existingRevDoc.exists()) {
      const existing = existingRevDoc.data();
      if (existing.movimientoOriginalId === movement.id) {
        return revOpId;
      }
      throw new Error('Conflicto de operación: este identificador de reversión ya fue utilizado.');
    }

    if (!origDoc.exists()) {
      throw new Error('El movimiento original no existe.');
    }

    const origData = origDoc.data();
    if (origData.revertido === true || origData.revertidoPorId) {
      throw new Error('Este movimiento ya fue revertido anteriormente.');
    }

    if (!prodDoc.exists()) {
      throw new Error('El producto asociado a este movimiento ya no existe.');
    }

    const prodData = prodDoc.data();
    const stockActual = typeof prodData.cantidad === 'number' ? prodData.cantidad : Number(prodData.cantidad) || 0;
    const origQty = typeof origData.cantidad === 'number' ? origData.cantidad : Number(origData.cantidad) || 0;
    const origTipo = origData.tipo;

    const esIncremento = origTipo === 'entrada' || origTipo === 'ajuste_positivo';
    let nuevoStock = stockActual;

    if (esIncremento) {
      if (stockActual < origQty) {
        throw new Error(
          `No se puede revertir: el stock actual (${stockActual}) es menor a las ${origQty} unidades a descontar. Revertirlo dejaría el inventario en negativo.`
        );
      }
      nuevoStock = stockActual - origQty;
    } else {
      nuevoStock = stockActual + origQty;
    }

    const motivoLimpio = motivo?.trim() || `Reversión de ${origTipo} (${origQty} u.)`;

    transaction.update(prodRef, {
      cantidad: nuevoStock,
      ultimoMovimientoId: revOpId,
      schemaVersion: INVENTORY_SCHEMA_VERSION,
      fechaEdicion: serverTimestamp(),
      usuarioEdicion: userEmail,
    });

    transaction.set(revMovRef, {
      productoId: movement.productoId,
      productoNombre: prodData.nombre || movement.productoNombre || 'Sin nombre',
      tipo: 'reversion',
      cantidad: origQty,
      stockAnterior: stockActual,
      stockPosterior: nuevoStock,
      movimientoOriginalId: movement.id,
      motivo: motivoLimpio,
      nota: `Reversión: ${motivoLimpio}`,
      operationId: revOpId,
      schemaVersion: INVENTORY_SCHEMA_VERSION,
      fecha: serverTimestamp(),
      usuario: userEmail,
    });

    transaction.update(origMovRef, {
      revertido: true,
      revertidoPorId: revOpId,
    });

    return revOpId;
  });
}

/**
 * Convierte un borrador en un movimiento real de stock mediante runTransaction atómica e idempotente.
 */
export async function executeProcessDraftToStock(
  params: ProcessDraftTransactionParams,
  firestoreInstance: Firestore = db
): Promise<string> {
  const { draftId, productId: productoId, tipo, cantidad, reason, userEmail } = params;
  const opId = params.operationId?.trim() || generateOperationId('dft');

  if (typeof cantidad !== 'number' || isNaN(cantidad) || cantidad <= 0) {
    throw new Error('La cantidad debe ser un número mayor a 0.');
  }

  const draftRef = doc(firestoreInstance, 'borradores', draftId);
  const prodRef = doc(firestoreInstance, 'productos', productoId);
  const movRef = doc(firestoreInstance, 'movimientos', opId);

  return await runTransaction(firestoreInstance, async (transaction) => {
    const [draftDoc, prodDoc, existingMovDoc] = await Promise.all([
      transaction.get(draftRef),
      transaction.get(prodRef),
      transaction.get(movRef),
    ]);

    if (existingMovDoc.exists()) {
      const existing = existingMovDoc.data();
      if (existing.borradorId === draftId && existing.productoId === productoId && existing.cantidad === cantidad) {
        return opId;
      }
      throw new Error('Conflicto de operación: este identificador ya fue utilizado con otros datos.');
    }

    if (!draftDoc.exists()) {
      throw new Error('El recordatorio ya no existe.');
    }

    const draftData = draftDoc.data();
    if (draftData.procesado === true) {
      throw new Error('Este recordatorio ya fue procesado anteriormente.');
    }

    if (!prodDoc.exists()) {
      throw new Error('El producto seleccionado ya no existe.');
    }

    const prodData = prodDoc.data();
    if (prodData.archivado === true) {
      throw new Error('El producto está archivado. Restauralo antes de procesar el recordatorio.');
    }

    const stockActual = typeof prodData.cantidad === 'number' ? prodData.cantidad : Number(prodData.cantidad) || 0;

    if (tipo === 'salida' && stockActual < cantidad) {
      throw new Error(`Stock insuficiente de ${prodData.nombre}. Stock actual: ${stockActual}`);
    }

    const nuevoStock = tipo === 'entrada' ? stockActual + cantidad : stockActual - cantidad;

    transaction.update(prodRef, {
      cantidad: nuevoStock,
      ultimoMovimientoId: opId,
      schemaVersion: INVENTORY_SCHEMA_VERSION,
      fechaEdicion: serverTimestamp(),
      usuarioEdicion: userEmail,
    });

    transaction.set(movRef, {
      productoId,
      productoNombre: prodData.nombre || 'Sin nombre',
      tipo,
      cantidad,
      stockAnterior: stockActual,
      stockPosterior: nuevoStock,
      borradorId: draftId,
      nota: reason?.trim() || `Procesado desde nota rápida: "${draftData.texto || ''}"`,
      operationId: opId,
      schemaVersion: INVENTORY_SCHEMA_VERSION,
      fecha: serverTimestamp(),
      usuario: userEmail,
    });

    transaction.update(draftRef, {
      procesado: true,
      fechaProcesado: serverTimestamp(),
      movimientoId: opId,
      operationId: opId,
    });

    return opId;
  });
}

/**
 * Archiva un producto de forma recuperable (solo si tiene stock === 0).
 */
export async function executeArchiveProduct(
  productoId: string,
  userEmail: string,
  firestoreInstance: Firestore = db
): Promise<void> {
  const prodRef = doc(firestoreInstance, 'productos', productoId);

  await runTransaction(firestoreInstance, async (transaction) => {
    const prodDoc = await transaction.get(prodRef);
    if (!prodDoc.exists()) {
      throw new Error('El producto no existe.');
    }

    const prodData = prodDoc.data();
    const stockActual = typeof prodData.cantidad === 'number' ? prodData.cantidad : Number(prodData.cantidad) || 0;
    if (stockActual !== 0) {
      throw new Error(
        `No se puede archivar "${prodData.nombre}" porque tiene ${stockActual} unidades en stock. Ajustá o retirá las existencias a 0 primero.`
      );
    }

    transaction.update(prodRef, {
      archivado: true,
      fechaArchivado: serverTimestamp(),
      fechaEdicion: serverTimestamp(),
      usuarioEdicion: userEmail,
    });

    const historyRef = doc(collection(firestoreInstance, 'historialEdiciones'));
    transaction.set(historyRef, {
      productoId,
      productoNombre: prodData.nombre || 'Sin nombre',
      tipo: 'archivado',
      motivo: 'Producto archivado (stock en 0)',
      usuario: userEmail,
      fecha: serverTimestamp(),
    });
  });
}

/**
 * Restaura un producto previamente archivado.
 */
export async function executeRestoreProduct(
  productoId: string,
  userEmail: string,
  firestoreInstance: Firestore = db
): Promise<void> {
  const prodRef = doc(firestoreInstance, 'productos', productoId);

  await runTransaction(firestoreInstance, async (transaction) => {
    const prodDoc = await transaction.get(prodRef);
    if (!prodDoc.exists()) {
      throw new Error('El producto no existe.');
    }

    const prodData = prodDoc.data();
    transaction.update(prodRef, {
      archivado: false,
      fechaArchivado: null,
      fechaEdicion: serverTimestamp(),
      usuarioEdicion: userEmail,
    });

    const historyRef = doc(collection(firestoreInstance, 'historialEdiciones'));
    transaction.set(historyRef, {
      productoId,
      productoNombre: prodData.nombre || 'Sin nombre',
      tipo: 'restauracion',
      motivo: 'Producto restaurado desde archivo',
      usuario: userEmail,
      fecha: serverTimestamp(),
    });
  });
}

export interface MergeProductsParams {
  primaryId: string;
  secondaryId: string;
  finalStock: number;
  finalName: string;
  finalCodigo?: string;
  finalMarca?: string;
  finalCategoria?: string;
  finalUbicacion?: string;
  motivo: string;
  operationId?: string;
  userEmail: string;
}

/**
 * Unifica de forma atómica e idempotente un producto duplicado (secundario) en uno principal.
 * - NO suma existencias automáticamente: aplica la `finalStock` físicamente verificada.
 * - NO elimina documentos originales ni movimientos históricos.
 * - Marca el secundario como unificado y archivado con stock 0, y conserva sus nombres/códigos como aliases.
 */
export async function executeMergeProducts(
  params: MergeProductsParams,
  firestoreInstance: Firestore = db
): Promise<string> {
  const {
    primaryId,
    secondaryId,
    finalStock,
    finalName,
    finalCodigo,
    finalMarca,
    finalCategoria,
    finalUbicacion,
    motivo,
    userEmail,
  } = params;

  if (primaryId === secondaryId) {
    throw new Error('No se puede unificar un producto consigo mismo.');
  }
  if (typeof finalStock !== 'number' || isNaN(finalStock) || finalStock < 0) {
    throw new Error('La existencia física final verificada debe ser un número mayor o igual a 0.');
  }
  if (!finalName.trim()) {
    throw new Error('El nombre definitivo del producto es obligatorio.');
  }

  const opId = params.operationId?.trim() || generateOperationId('mrg');
  const secMovId = `${opId}_sec`;
  const primaryRef = doc(firestoreInstance, 'productos', primaryId);
  const secondaryRef = doc(firestoreInstance, 'productos', secondaryId);
  const primaryMovRef = doc(firestoreInstance, 'movimientos', opId);

  return await runTransaction(firestoreInstance, async (transaction) => {
    const [primDoc, secDoc, existingMovDoc] = await Promise.all([
      transaction.get(primaryRef),
      transaction.get(secondaryRef),
      transaction.get(primaryMovRef),
    ]);

    if (existingMovDoc.exists()) {
      return opId;
    }

    if (!primDoc.exists() || !secDoc.exists()) {
      throw new Error('Alguno de los productos seleccionados ya no existe.');
    }

    const primData = primDoc.data();
    const secData = secDoc.data();

    if (primData.unificadoEnId || secData.unificadoEnId) {
      throw new Error('Uno de los productos ya fue unificado anteriormente.');
    }

    const primStock = typeof primData.cantidad === 'number' ? primData.cantidad : Number(primData.cantidad) || 0;
    const secStock = typeof secData.cantidad === 'number' ? secData.cantidad : Number(secData.cantidad) || 0;
    const motivoLimpio = motivo.trim() || `Unificación con ${secData.nombre} (${secData.codigo || secDoc.id})`;

    const mergedAliases = Array.from(
      new Set([
        ...(Array.isArray(primData.aliases) ? primData.aliases : []),
        ...(Array.isArray(secData.aliases) ? secData.aliases : []),
        secData.nombre,
      ].filter((v) => v && String(v).trim() && String(v).trim() !== finalName.trim()))
    );

    const mergedAltCodes = Array.from(
      new Set([
        ...(Array.isArray(primData.codigosAlternativos) ? primData.codigosAlternativos : []),
        ...(Array.isArray(secData.codigosAlternativos) ? secData.codigosAlternativos : []),
        secData.codigo,
      ].filter((v) => v && String(v).trim() && String(v).trim() !== (finalCodigo || primData.codigo || '').trim()))
    );

    const primaryUpdate: Record<string, any> = {
      nombre: finalName.trim(),
      codigo: (finalCodigo ?? primData.codigo ?? '').trim(),
      marca: (finalMarca ?? primData.marca ?? '').trim(),
      categoria: (finalCategoria ?? primData.categoria ?? '').trim(),
      ubicacion: (finalUbicacion ?? primData.ubicacion ?? '').trim(),
      cantidad: finalStock,
      aliases: mergedAliases,
      codigosAlternativos: mergedAltCodes,
      schemaVersion: INVENTORY_SCHEMA_VERSION,
      fechaEdicion: serverTimestamp(),
      usuarioEdicion: userEmail,
    };

    if (finalStock !== primStock) {
      primaryUpdate.ultimoMovimientoId = opId;
      transaction.set(primaryMovRef, {
        productoId: primaryId,
        productoNombre: finalName.trim(),
        tipo: 'unificacion',
        cantidad: Math.abs(finalStock - primStock),
        stockAnterior: primStock,
        stockPosterior: finalStock,
        motivo: motivoLimpio,
        nota: `Unificación (${primStock} → ${finalStock}): ${motivoLimpio}`,
        operationId: opId,
        schemaVersion: INVENTORY_SCHEMA_VERSION,
        fecha: serverTimestamp(),
        usuario: userEmail,
      });
    }

    transaction.update(primaryRef, primaryUpdate);

    // Secundario: archivado, vinculado al principal y stock en 0 con movimiento de cierre si tenía existencias
    const secondaryUpdate: Record<string, any> = {
      archivado: true,
      unificadoEnId: primaryId,
      cantidad: 0,
      fechaUnificacion: serverTimestamp(),
      fechaArchivado: serverTimestamp(),
      fechaEdicion: serverTimestamp(),
      usuarioEdicion: userEmail,
    };

    if (secStock > 0) {
      secondaryUpdate.ultimoMovimientoId = secMovId;
      const secMovRef = doc(firestoreInstance, 'movimientos', secMovId);
      transaction.set(secMovRef, {
        productoId: secondaryId,
        productoNombre: secData.nombre || 'Sin nombre',
        tipo: 'unificacion',
        cantidad: secStock,
        stockAnterior: secStock,
        stockPosterior: 0,
        motivo: `Unificado en ${finalName.trim()}`,
        nota: `Cierre por unificación en producto principal (${primaryId})`,
        operationId: secMovId,
        schemaVersion: INVENTORY_SCHEMA_VERSION,
        fecha: serverTimestamp(),
        usuario: userEmail,
      });
    }

    transaction.update(secondaryRef, secondaryUpdate);

    // Auditoría en historialEdiciones para ambos productos
    const histRef = doc(collection(firestoreInstance, 'historialEdiciones'));
    transaction.set(histRef, {
      productoId: primaryId,
      productoNombre: finalName.trim(),
      tipo: 'unificacion',
      cantidadAnterior: primStock,
      cantidadNueva: finalStock,
      motivo: `${motivoLimpio} | Secundario: ${secData.nombre} (stock previo: ${secStock})`,
      usuario: userEmail,
      fecha: serverTimestamp(),
    });

    return opId;
  });
}
