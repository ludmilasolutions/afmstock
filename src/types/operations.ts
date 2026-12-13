export type SectorId = 'sector_1' | 'sector_2' | 'sector_3';

export interface SectorConfig {
  id: SectorId;
  nombre: string;
}

export interface DepositoConfig {
  sectores: SectorConfig[];
  diasCajaPendienteAlerta: number;
  diasBorradorAntiguoAlerta: number;
  stockBajoDefecto: number;
}

export const DEFAULT_DEPOSITO_CONFIG: DepositoConfig = {
  sectores: [
    { id: 'sector_1', nombre: 'Sector 1' },
    { id: 'sector_2', nombre: 'Sector 2' },
    { id: 'sector_3', nombre: 'Sector 3' },
  ],
  diasCajaPendienteAlerta: 3,
  diasBorradorAntiguoAlerta: 5,
  stockBajoDefecto: 5,
};

export type AlertSeverity = 'alta' | 'media' | 'baja';

export type AlertCategory =
  | 'caja_pendiente'
  | 'caja_en_traslado'
  | 'recepcion_parcial'
  | 'comprobante_desactualizado'
  | 'sin_stock'
  | 'stock_bajo'
  | 'sin_ubicacion'
  | 'duplicados'
  | 'borrador_antiguo'
  | 'conteo_pendiente';

export interface OperationalAlert {
  id: string;
  categoria: AlertCategory;
  severidad: AlertSeverity;
  titulo: string;
  detalle: string;
  targetSection: string;
  entityId?: string;
}

export type CountScope = 'general' | 'sector' | 'categoria' | 'seleccion';
export type CountStatus = 'en_curso' | 'finalizado' | 'conciliado' | 'cancelado';

export interface CountItem {
  productoId: string;
  productoNombre: string;
  productoCodigo: string;
  productoMarca?: string;
  sector?: string;
  stockTeoricoInicio: number;
  cantidadFisica: number | null;
  conciliado?: boolean;
  movimientoConciliacionId?: string;
  observacion?: string;
}

export interface ConteoFisico {
  id: string;
  codigo: string; // Ej: CF-000001
  alcance: CountScope;
  filtroValor?: string;
  modoCiego: boolean;
  estado: CountStatus;
  items: CountItem[];
  observaciones?: string;
  fechaInicioMs: number;
  fechaCreacion?: any;
  fechaActualizacion?: any;
  fechaFinalizacion?: any;
}
