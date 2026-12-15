import type { Movimiento } from '@/types/movement';

export type MovementVisualKind =
  | 'recepcion_caja'
  | 'ingreso_directo'
  | 'retiro'
  | 'conteo_fisico'
  | 'ajuste'
  | 'reversion'
  | 'creacion';

export interface MovementVisualMeta {
  kind: MovementVisualKind;
  label: string;
  badgeClass: string;
  qtyClass: string;
  sign: '+' | '−' | '';
}

export function classifyMovementVisual(m: Movimiento): MovementVisualMeta {
  const notaLower = (m.nota || '').toLowerCase();

  if (m.tipo === 'reversion') {
    return {
      kind: 'reversion',
      label: 'Reversión',
      badgeClass: 'bg-amber-50 text-amber-900 border border-amber-200',
      qtyClass: 'text-amber-700',
      sign: '',
    };
  }
  if (m.tipo === 'creacion') {
    return {
      kind: 'creacion',
      label: 'Alta inicial',
      badgeClass: 'bg-indigo-50 text-indigo-800 border border-indigo-200',
      qtyClass: 'text-indigo-600',
      sign: '',
    };
  }
  if (m.tipo === 'entrada' && (notaLower.includes('recepción caja') || notaLower.includes('recepcion caja') || /\bc-\d{4,}/i.test(m.nota || ''))) {
    return {
      kind: 'recepcion_caja',
      label: 'Recepción de caja',
      badgeClass: 'bg-teal-50 text-teal-900 border border-teal-200',
      qtyClass: 'text-emerald-700',
      sign: '+',
    };
  }
  if (m.tipo === 'entrada') {
    return {
      kind: 'ingreso_directo',
      label: 'Ingreso directo',
      badgeClass: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
      qtyClass: 'text-emerald-600',
      sign: '+',
    };
  }
  if ((m.tipo === 'ajuste_positivo' || m.tipo === 'ajuste_negativo') && (notaLower.includes('conteo') || notaLower.includes('concil') || /\bcf-\d{4,}/i.test(m.nota || ''))) {
    const isPos = m.tipo === 'ajuste_positivo';
    return {
      kind: 'conteo_fisico',
      label: 'Conteo físico',
      badgeClass: 'bg-violet-50 text-violet-900 border border-violet-200',
      qtyClass: isPos ? 'text-emerald-600' : 'text-rose-600',
      sign: isPos ? '+' : '−',
    };
  }
  if (m.tipo === 'ajuste_positivo' || m.tipo === 'ajuste_negativo') {
    const isPos = m.tipo === 'ajuste_positivo';
    return {
      kind: 'ajuste',
      label: 'Ajuste',
      badgeClass: 'bg-sky-50 text-sky-900 border border-sky-200',
      qtyClass: isPos ? 'text-emerald-600' : 'text-rose-600',
      sign: isPos ? '+' : '−',
    };
  }
  return {
    kind: 'retiro',
    label: 'Retiro',
    badgeClass: 'bg-rose-50 text-rose-800 border border-rose-200',
    qtyClass: 'text-rose-600',
    sign: '−',
  };
}
