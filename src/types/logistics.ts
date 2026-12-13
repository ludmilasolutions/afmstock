export type BoxStatus =
  | 'borrador'
  | 'preparada'
  | 'en_traslado'
  | 'recibida_parcial'
  | 'recibida_completa'
  | 'cancelada';

export interface BoxItem {
  productoId: string;
  productoNombre: string;
  productoCodigo: string;
  productoMarca?: string;
  cantidadEsperada: number;
  cantidadRecibida: number;
}

export interface BoxEvent {
  tipo: 'creacion' | 'edicion' | 'estado' | 'recepcion' | 'cancelacion' | 'impresion_solicitada';
  fecha: string;
  detalle: string;
  version?: number;
}

export interface CajaLogistica {
  id: string;
  codigo: string; // Ej: C-000001
  estado: BoxStatus;
  version: number;
  items: BoxItem[];
  observaciones?: string;
  trasladoId?: string;
  trasladoCodigo?: string;
  ultimaVersionImpresa?: number;
  fechaCreacion?: any;
  fechaActualizacion?: any;
  historialEventos?: BoxEvent[];
}

export type TransferStatus = 'en_traslado' | 'parcial' | 'completado' | 'cancelado';

export interface TrasladoLogistico {
  id: string;
  codigo: string; // Ej: T-000001
  cajaIds: string[];
  cajaCodigos: string[];
  estado: TransferStatus;
  observaciones?: string;
  fechaCreacion?: any;
}

export interface RetiroItem {
  productoId: string;
  productoNombre: string;
  productoCodigo: string;
  productoMarca?: string;
  cantidad: number;
}

export interface RetiroMultiple {
  id: string;
  codigo: string; // Ej: R-000001
  estado: 'confirmado';
  items: RetiroItem[];
  observaciones?: string;
  operationId: string;
  movimientoIds: string[];
  fechaCreacion?: any;
}

export const MAX_ITEMS_PER_ATOMIC_OP = 5;
export const MAX_ITEMS_PER_BOX = 50;
