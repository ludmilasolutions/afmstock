export type MovementType =
  | 'entrada'
  | 'salida'
  | 'creacion'
  | 'ajuste_positivo'
  | 'ajuste_negativo'
  | 'reversion'
  | 'unificacion';

export interface Movimiento {
  id: string;
  productoId: string;
  productoNombre: string;
  tipo: MovementType;
  cantidad: number;
  nota?: string;
  fecha?: any;
  usuario?: string;

  // Campos del esquema v2 (Misión 02) — opcionales para compatibilidad retroactiva con históricos
  schemaVersion?: number;
  operationId?: string;
  stockAnterior?: number;
  stockPosterior?: number;
  movimientoOriginalId?: string;
  revertido?: boolean;
  revertidoPorId?: string;
  motivo?: string;
  borradorId?: string;
}

export interface MovimientoInput {
  productoId: string;
  productoNombre?: string;
  tipo: 'entrada' | 'salida';
  cantidad: number;
  nota?: string;
  operationId?: string;
}
