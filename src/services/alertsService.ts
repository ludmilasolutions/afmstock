import type { Producto } from '../types/product';
import type { Borrador } from '../types/draft';
import type { CajaLogistica } from '../types/logistics';
import type { ConteoFisico, DepositoConfig, OperationalAlert } from '../types/operations';
import { DEFAULT_DEPOSITO_CONFIG } from '../types/operations';
import { analyzeCatalogDuplicates } from '../search/duplicateDetector';

const DAY_MS = 24 * 60 * 60 * 1000;

function toMs(ts: any): number | null {
  if (!ts) return null;
  if (typeof ts === 'number') return ts;
  if (typeof ts?.toDate === 'function') return ts.toDate().getTime();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  const parsed = Date.parse(String(ts));
  return Number.isNaN(parsed) ? null : parsed;
}

export function computeOperationalAlerts(params: {
  products: Producto[];
  boxes: CajaLogistica[];
  drafts: Borrador[];
  counts: ConteoFisico[];
  config?: DepositoConfig;
  nowMs?: number;
}): OperationalAlert[] {
  const { products, boxes, drafts, counts } = params;
  const config = params.config || DEFAULT_DEPOSITO_CONFIG;
  const now = params.nowMs ?? Date.now();
  const alerts: OperationalAlert[] = [];

  const activeProducts = products.filter((p) => !p.archivado && !p.unificadoEnId);

  // 1. Cajas pendientes / en traslado / recepción parcial / comprobante desactualizado
  for (const box of boxes) {
    if (box.estado === 'cancelada' || box.estado === 'recibida_completa') continue;

    if (box.estado === 'recibida_parcial') {
      alerts.push({
        id: `box_partial_${box.id}`,
        categoria: 'recepcion_parcial',
        severidad: 'alta',
        titulo: `Recepción parcial pendiente (${box.codigo})`,
        detalle: 'Esta caja todavía tiene unidades pendientes de ingreso al depósito.',
        targetSection: 'logistics',
        entityId: box.id,
      });
    } else if (box.estado === 'en_traslado') {
      alerts.push({
        id: `box_transit_${box.id}`,
        categoria: 'caja_en_traslado',
        severidad: 'alta',
        titulo: `Caja en traslado sin recibir (${box.codigo})`,
        detalle: `${box.items.length} artículos esperando confirmación física de recepción.`,
        targetSection: 'logistics',
        entityId: box.id,
      });
    } else {
      const createdMs = toMs(box.fechaCreacion);
      if (createdMs && now - createdMs >= config.diasCajaPendienteAlerta * DAY_MS) {
        const dias = Math.floor((now - createdMs) / DAY_MS);
        alerts.push({
          id: `box_old_${box.id}`,
          categoria: 'caja_pendiente',
          severidad: 'media',
          titulo: `Caja pendiente hace ${dias} días (${box.codigo})`,
          detalle: 'Todavía no fue trasladada ni recibida en el depósito.',
          targetSection: 'logistics',
          entityId: box.id,
        });
      }
    }

    if (box.ultimaVersionImpresa && box.ultimaVersionImpresa < (box.version || 1)) {
      alerts.push({
        id: `box_reprint_${box.id}_v${box.version}`,
        categoria: 'comprobante_desactualizado',
        severidad: 'media',
        titulo: `Comprobante desactualizado (${box.codigo})`,
        detalle: `Impreso v${box.ultimaVersionImpresa}, contenido actual v${box.version}. Conviene reimprimir.`,
        targetSection: 'logistics',
        entityId: box.id,
      });
    }
  }

  // 2. Conteos físicos en curso o finalizados sin conciliar
  for (const c of counts) {
    if (c.estado === 'en_curso' || c.estado === 'finalizado') {
      alerts.push({
        id: `count_${c.id}_${c.estado}`,
        categoria: 'conteo_pendiente',
        severidad: c.estado === 'finalizado' ? 'alta' : 'media',
        titulo:
          c.estado === 'finalizado'
            ? `Conteo ${c.codigo} listo para conciliar`
            : `Conteo físico ${c.codigo} en curso`,
        detalle: `${c.items.length} productos incluidos.`,
        targetSection: 'counts',
        entityId: c.id,
      });
    }
  }

  // 3. Stock sin existencias y stock bajo (agrupados para no saturar)
  const sinStock = activeProducts.filter((p) => (p.cantidad || 0) <= 0);
  if (sinStock.length > 0) {
    alerts.push({
      id: `stock_zero_${sinStock.length}`,
      categoria: 'sin_stock',
      severidad: 'alta',
      titulo: `${sinStock.length} producto${sinStock.length === 1 ? '' : 's'} sin stock`,
      detalle: 'Revisá el inventario filtrado por "Sin stock" para reponer.',
      targetSection: 'products',
    });
  }

  const stockBajo = activeProducts.filter((p) => {
    const qty = p.cantidad || 0;
    const min = p.stockMinimo ?? config.stockBajoDefecto;
    return qty > 0 && qty <= min;
  });
  if (stockBajo.length > 0) {
    alerts.push({
      id: `stock_low_${stockBajo.length}`,
      categoria: 'stock_bajo',
      severidad: 'media',
      titulo: `${stockBajo.length} producto${stockBajo.length === 1 ? '' : 's'} con stock bajo`,
      detalle: 'Cantidades iguales o menores al umbral configurado.',
      targetSection: 'products',
    });
  }

  // 4. Productos sin ubicación (sector)
  const sinSector = activeProducts.filter((p) => !(p as any).sector);
  if (sinSector.length > 0) {
    alerts.push({
      id: `no_sector_${sinSector.length}`,
      categoria: 'sin_ubicacion',
      severidad: 'baja',
      titulo: `${sinSector.length} productos sin sector asignado`,
      detalle: 'Podés asignarlos a Sector 1, 2 o 3 desde Sectores o Calidad.',
      targetSection: 'sectors',
    });
  }

  // 5. Posibles duplicados
  const dupGroups = analyzeCatalogDuplicates(activeProducts);
  if (dupGroups.length > 0) {
    alerts.push({
      id: `dups_${dupGroups.length}`,
      categoria: 'duplicados',
      severidad: 'media',
      titulo: `${dupGroups.length} grupo${dupGroups.length === 1 ? '' : 's'} de posibles duplicados`,
      detalle: 'Revisalos y unificalos de forma segura desde el Centro de Duplicados.',
      targetSection: 'duplicates',
    });
  }

  // 6. Borradores antiguos sin procesar
  const oldDrafts = drafts.filter((d) => {
    if (d.procesado) return false;
    const ms = toMs(d.fecha);
    return ms !== null && now - ms >= config.diasBorradorAntiguoAlerta * DAY_MS;
  });
  if (oldDrafts.length > 0) {
    alerts.push({
      id: `drafts_old_${oldDrafts.length}`,
      categoria: 'borrador_antiguo',
      severidad: 'baja',
      titulo: `${oldDrafts.length} nota${oldDrafts.length === 1 ? '' : 's'} rápida${oldDrafts.length === 1 ? '' : 's'} pendiente${oldDrafts.length === 1 ? '' : 's'}`,
      detalle: `Tienen más de ${config.diasBorradorAntiguoAlerta} días sin procesar.`,
      targetSection: 'drafts',
    });
  }

  const order: Record<string, number> = { alta: 0, media: 1, baja: 2 };
  return alerts.sort((a, b) => order[a.severidad] - order[b.severidad]);
}
