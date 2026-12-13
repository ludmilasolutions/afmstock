import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Firestore,
} from 'firebase/firestore';
import { db } from './firebase/config';
import { Producto, ProductoInput } from '@/types/product';
import {
  executeAdjustStock,
  executeArchiveProduct,
  executeRestoreProduct,
  executeMergeProducts,
  MergeProductsParams,
  generateOperationId,
  INVENTORY_SCHEMA_VERSION,
} from './inventoryTransactionService';

/**
 * Adaptador seguro para documentos de Firestore a la interfaz Producto
 */
export function mapDocToProducto(id: string, data: Record<string, any>): Producto {
  return {
    id,
    codigo: String(data.codigo || data.sku || '').trim(),
    nombre: String(data.nombre || 'Sin nombre').trim(),
    cantidad: typeof data.cantidad === 'number' ? data.cantidad : Number(data.cantidad) || 0,
    stockMinimo: typeof data.stockMinimo === 'number' ? data.stockMinimo : Number(data.stockMinimo) || 5,
    ubicacion: data.ubicacion ? String(data.ubicacion).trim() : undefined,
    sector: data.sector ? String(data.sector).trim() : undefined,
    marca: data.marca ? String(data.marca).trim() : undefined,
    proveedor: data.proveedor ? String(data.proveedor).trim() : undefined,
    notas: data.notas ? String(data.notas).trim() : undefined,
    categoria: data.categoria ? String(data.categoria).trim() : undefined,
    archivado: data.archivado === true,
    fechaArchivado: data.fechaArchivado,
    unificadoEnId: data.unificadoEnId ? String(data.unificadoEnId) : undefined,
    fechaUnificacion: data.fechaUnificacion,
    aliases: Array.isArray(data.aliases) ? data.aliases.map(String) : undefined,
    codigosAlternativos: Array.isArray(data.codigosAlternativos) ? data.codigosAlternativos.map(String) : undefined,
    fotos: Array.isArray(data.fotos) ? data.fotos : undefined,
    ultimoMovimientoId: data.ultimoMovimientoId ? String(data.ultimoMovimientoId) : undefined,
    schemaVersion: typeof data.schemaVersion === 'number' ? data.schemaVersion : undefined,
    sku: data.sku,
    codigo_barra: data.codigo_barra,
    unidad: data.unidad,
    fechaCreacion: data.fechaCreacion,
    usuarioCreacion: data.usuarioCreacion,
    fechaEdicion: data.fechaEdicion,
    usuarioEdicion: data.usuarioEdicion,
  };
}

export function subscribeProducts(
  onData: (products: Producto[]) => void,
  onError?: (error: Error) => void,
  firestoreInstance: Firestore = db
) {
  const colRef = collection(firestoreInstance, 'productos');
  return onSnapshot(
    colRef,
    (snapshot) => {
      const items = snapshot.docs.map((d) => mapDocToProducto(d.id, d.data()));
      items.sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' }));
      onData(items);
    },
    (err) => {
      console.error('Error suscribiendo a productos:', err);
      onError?.(err);
    }
  );
}

export async function generateNextProductCode(firestoreInstance: Firestore = db): Promise<string> {
  const snap = await getDocs(collection(firestoreInstance, 'productos'));
  const existingCodes = new Set(snap.docs.map((d) => d.data().codigo));
  const numericCodes = snap.docs
    .map((d) => d.data().codigo)
    .filter((c) => c && (c.startsWith('PROD-') || c.startsWith('PRD-')))
    .map((c) => parseInt(c.replace(/^(PROD|PRD)-/, ''), 10))
    .filter((n) => !isNaN(n));

  let maxNum = numericCodes.length ? Math.max(...numericCodes) + 1 : 1;
  let candidate = `PROD-${String(maxNum).padStart(4, '0')}`;
  while (existingCodes.has(candidate)) {
    maxNum++;
    candidate = `PROD-${String(maxNum).padStart(4, '0')}`;
  }
  return candidate;
}

export async function createProduct(
  input: ProductoInput,
  userEmail: string,
  firestoreInstance: Firestore = db
): Promise<string> {
  let codigo = (input.codigo || '').trim();
  if (!codigo) {
    codigo = await generateNextProductCode(firestoreInstance);
  } else {
    const q = query(collection(firestoreInstance, 'productos'), where('codigo', '==', codigo));
    const dupCheck = await getDocs(q);
    if (!dupCheck.empty) {
      throw new Error(`Ya existe un producto con el código "${codigo}"`);
    }
  }

  const initialQty = Math.max(0, Number(input.cantidad) || 0);
  const stockMin = Math.max(0, Number(input.stockMinimo) || 5);
  const prodRef = doc(collection(firestoreInstance, 'productos'));
  const initMovId = initialQty > 0 ? generateOperationId('init') : undefined;

  const payload: Record<string, any> = {
    ...input,
    codigo,
    nombre: input.nombre,
    cantidad: initialQty,
    stockMinimo: stockMin,
    archivado: false,
    schemaVersion: INVENTORY_SCHEMA_VERSION,
    ...(initMovId ? { ultimoMovimientoId: initMovId } : {}),
    fechaCreacion: serverTimestamp(),
    usuarioCreacion: userEmail,
    fechaEdicion: serverTimestamp(),
    usuarioEdicion: userEmail,
  };

  await runTransaction(firestoreInstance, async (transaction) => {
    transaction.set(prodRef, payload);

    const historyRef = doc(collection(firestoreInstance, 'historialEdiciones'));
    transaction.set(historyRef, {
      productoId: prodRef.id,
      productoNombre: payload.nombre,
      datosNuevos: payload,
      tipo: 'creacion',
      usuario: userEmail,
      fecha: serverTimestamp(),
    });

    if (initialQty > 0 && initMovId) {
      const movRef = doc(firestoreInstance, 'movimientos', initMovId);
      transaction.set(movRef, {
        productoId: prodRef.id,
        productoNombre: payload.nombre,
        tipo: 'creacion',
        cantidad: initialQty,
        stockAnterior: 0,
        stockPosterior: initialQty,
        nota: 'Registro inicial por alta de producto',
        operationId: initMovId,
        schemaVersion: INVENTORY_SCHEMA_VERSION,
        usuario: userEmail,
        fecha: serverTimestamp(),
      });
    }
  });

  return prodRef.id;
}

export async function updateProduct(
  id: string,
  input: Partial<ProductoInput>,
  userEmail: string,
  firestoreInstance: Firestore = db
): Promise<void> {
  const docRef = doc(firestoreInstance, 'productos', id);
  const oldDoc = await getDoc(docRef);
  if (!oldDoc.exists()) {
    throw new Error('El producto no existe.');
  }

  const oldData = oldDoc.data();

  if (input.codigo && input.codigo.trim() !== oldData.codigo) {
    const q = query(collection(firestoreInstance, 'productos'), where('codigo', '==', input.codigo.trim()));
    const dup = await getDocs(q);
    if (!dup.empty && dup.docs.some((d) => d.id !== id)) {
      throw new Error(`El código "${input.codigo}" ya está asignado a otro producto.`);
    }
  }

  // Nunca permitir que updateProduct modifique `cantidad` directamente
  const { cantidad: _ignoredCantidad, ...safeMetadata } = input;

  const updateData: Record<string, any> = {
    ...safeMetadata,
    fechaEdicion: serverTimestamp(),
    usuarioEdicion: userEmail,
  };

  await addDoc(collection(firestoreInstance, 'historialEdiciones'), {
    productoId: id,
    productoNombre: oldData.nombre,
    datosAnteriores: oldData,
    datosNuevos: updateData,
    tipo: 'edicion',
    usuario: userEmail,
    fecha: serverTimestamp(),
  });

  await updateDoc(docRef, updateData);
}

export async function adjustProductStock(
  productoId: string,
  newStock: number,
  motivo: string,
  userEmail: string,
  firestoreInstance: Firestore = db,
  operationId?: string
): Promise<void> {
  await executeAdjustStock(
    { productoId, newStock, motivo, userEmail, operationId },
    firestoreInstance
  );
}

export async function archiveProduct(
  productId: string,
  userEmail: string,
  firestoreInstance: Firestore = db
): Promise<void> {
  await executeArchiveProduct(productId, userEmail, firestoreInstance);
}

export async function restoreProduct(
  productId: string,
  userEmail: string,
  firestoreInstance: Firestore = db
): Promise<void> {
  await executeRestoreProduct(productId, userEmail, firestoreInstance);
}

export async function mergeProducts(
  params: MergeProductsParams,
  firestoreInstance: Firestore = db
): Promise<string> {
  return await executeMergeProducts(params, firestoreInstance);
}
