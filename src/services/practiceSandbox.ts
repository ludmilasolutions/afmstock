/**
 * AFM STOCK — Motor de Modo Práctica Seguro (100% Aislado en Memoria Local)
 *
 * GARANTÍA ARQUITECTÓNICA:
 * Este módulo NO importa Firebase, Firestore ni ningún servicio de producción.
 * Todas las operaciones (entradas, salidas, cajas, recepciones, retiros, conteos y reversiones)
 * modifican exclusivamente un estado simulado en memoria.
 */

export interface PracticeProduct {
  id: string;
  codigo: string;
  nombre: string;
  marca: string;
  cantidad: number;
  sector: string;
}

export interface PracticeBox {
  codigo: string;
  estado: 'preparada' | 'recibida_completa';
  items: { productoId: string; nombre: string; marca: string; cantidad: number }[];
}

export interface PracticeMovement {
  id: string;
  tipo: 'entrada' | 'salida' | 'reversion' | 'ajuste';
  productoId: string;
  productoNombre: string;
  cantidad: number;
  nota: string;
  revertido?: boolean;
}

export interface PracticeState {
  products: PracticeProduct[];
  boxes: PracticeBox[];
  movements: PracticeMovement[];
  nextBoxSeq: number;
  nextMovSeq: number;
}

export function createInitialPracticeState(): PracticeState {
  return {
    products: [
      { id: 'prac-1', codigo: 'P-101', nombre: 'Lámpara LED 7W fría', marca: 'Candela', cantidad: 12, sector: 'Sector 1' },
      { id: 'prac-2', codigo: 'P-102', nombre: 'Lámpara LED 7W fría', marca: 'Bright', cantidad: 8, sector: 'Sector 1' },
      { id: 'prac-3', codigo: 'P-205', nombre: 'Mecha acero rápido 8mm', marca: 'Bosch', cantidad: 20, sector: 'Sector 2' },
      { id: 'prac-4', codigo: 'P-310', nombre: 'Cinta aisladora negra', marca: '3M', cantidad: 15, sector: 'Sector 3' },
    ],
    boxes: [],
    movements: [],
    nextBoxSeq: 1,
    nextMovSeq: 1,
  };
}

export function practiceEntry(state: PracticeState, productId: string, qty: number): PracticeState {
  if (qty <= 0) throw new Error('Ingresá una cantidad mayor a 0.');
  const prod = state.products.find((p) => p.id === productId);
  if (!prod) throw new Error('Producto de práctica no encontrado.');
  const movId = `PRAC-M${state.nextMovSeq}`;
  return {
    ...state,
    nextMovSeq: state.nextMovSeq + 1,
    products: state.products.map((p) => (p.id === productId ? { ...p, cantidad: p.cantidad + qty } : p)),
    movements: [
      { id: movId, tipo: 'entrada', productoId: prod.id, productoNombre: `${prod.nombre} (${prod.marca})`, cantidad: qty, nota: 'Entrada directa (práctica)' },
      ...state.movements,
    ],
  };
}

export function practiceExit(state: PracticeState, productId: string, qty: number): PracticeState {
  if (qty <= 0) throw new Error('Ingresá una cantidad mayor a 0.');
  const prod = state.products.find((p) => p.id === productId);
  if (!prod) throw new Error('Producto de práctica no encontrado.');
  if (qty > prod.cantidad) throw new Error(`Stock insuficiente en práctica (disponible: ${prod.cantidad}).`);
  const movId = `PRAC-M${state.nextMovSeq}`;
  return {
    ...state,
    nextMovSeq: state.nextMovSeq + 1,
    products: state.products.map((p) => (p.id === productId ? { ...p, cantidad: p.cantidad - qty } : p)),
    movements: [
      { id: movId, tipo: 'salida', productoId: prod.id, productoNombre: `${prod.nombre} (${prod.marca})`, cantidad: qty, nota: 'Retiro físico (práctica)' },
      ...state.movements,
    ],
  };
}

/**
 * Preparar caja en práctica: NUNCA modifica el stock simulado.
 */
export function practicePrepareBox(state: PracticeState, productId: string, qty: number): PracticeState {
  if (qty <= 0) throw new Error('Ingresá una cantidad mayor a 0.');
  const prod = state.products.find((p) => p.id === productId);
  if (!prod) throw new Error('Producto de práctica no encontrado.');
  const codigo = `PRAC-C${String(state.nextBoxSeq).padStart(3, '0')}`;
  return {
    ...state,
    nextBoxSeq: state.nextBoxSeq + 1,
    boxes: [
      { codigo, estado: 'preparada', items: [{ productoId: prod.id, nombre: prod.nombre, marca: prod.marca, cantidad: qty }] },
      ...state.boxes,
    ],
  };
}

/**
 * Recibir caja en práctica: recién aquí suma al stock simulado.
 */
export function practiceReceiveBox(state: PracticeState, boxCode: string): PracticeState {
  const box = state.boxes.find((b) => b.codigo === boxCode && b.estado === 'preparada');
  if (!box) throw new Error('La caja de práctica ya fue recibida o no existe.');
  let next = { ...state };
  for (const it of box.items) {
    next = practiceEntry(next, it.productoId, it.cantidad);
  }
  return {
    ...next,
    boxes: next.boxes.map((b) => (b.codigo === boxCode ? { ...b, estado: 'recibida_completa' } : b)),
  };
}

export function practiceRevertMovement(state: PracticeState, movId: string): PracticeState {
  const mov = state.movements.find((m) => m.id === movId && !m.revertido);
  if (!mov) throw new Error('Movimiento no encontrado o ya revertido.');
  const prod = state.products.find((p) => p.id === mov.productoId);
  if (!prod) return state;

  const delta = mov.tipo === 'entrada' ? -mov.cantidad : mov.cantidad;
  if (prod.cantidad + delta < 0) throw new Error('No se puede revertir porque dejaría stock negativo.');

  const revId = `PRAC-M${state.nextMovSeq}`;
  return {
    ...state,
    nextMovSeq: state.nextMovSeq + 1,
    products: state.products.map((p) => (p.id === prod.id ? { ...p, cantidad: p.cantidad + delta } : p)),
    movements: [
      { id: revId, tipo: 'reversion', productoId: prod.id, productoNombre: mov.productoNombre, cantidad: mov.cantidad, nota: `Reversión de ${mov.id} (práctica)` },
      ...state.movements.map((m) => (m.id === movId ? { ...m, revertido: true } : m)),
    ],
  };
}
