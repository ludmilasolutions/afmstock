export interface ProductPhoto {
  id: string;
  url: string;
  thumbnailUrl: string;
  isPrimary?: boolean;
  createdAt?: string;
}

export interface Producto {
  id: string;
  codigo: string;
  nombre: string;
  cantidad: number;
  stockMinimo: number;
  ubicacion?: string;
  sector?: string;
  marca?: string;
  proveedor?: string;
  notas?: string;
  categoria?: string;

  // Archivado y unificación recuperable (Mega Misión 02)
  archivado?: boolean;
  fechaArchivado?: any;
  unificadoEnId?: string;
  fechaUnificacion?: any;
  aliases?: string[];
  codigosAlternativos?: string[];
  fotos?: ProductPhoto[];

  // Trazabilidad de última operación atómica (Misión 02)
  ultimoMovimientoId?: string;
  schemaVersion?: number;

  // Compatibilidad con registros históricos y campos heterogéneos
  sku?: string;
  codigo_barra?: string;
  unidad?: string;
  fechaCreacion?: any;
  usuarioCreacion?: string;
  fechaEdicion?: any;
  usuarioEdicion?: string;
  [key: string]: any;
}

export type ProductoInput = Omit<Producto, 'id'>;

export type StockStatusLevel = 'ok' | 'low' | 'critical';

export interface StockStatus {
  level: StockStatusLevel;
  label: string;
  colorClass: string;
  badgeClass: string;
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
