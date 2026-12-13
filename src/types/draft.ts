export interface Borrador {
  id: string;
  texto: string;
  fecha?: any;
  usuario?: string;
  procesado?: boolean;
  fechaProcesado?: any;
  movimientoId?: string;
  operationId?: string;
}
