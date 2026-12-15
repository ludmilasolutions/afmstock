import React, { useState, useEffect, useCallback } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Spinner } from '@/components/common/Spinner';
import { Producto } from '@/types/product';
import { Movimiento } from '@/types/movement';
import { HistorialItem } from '@/types/history';
import { getProductMovements, getProductEdits } from '@/services/historyService';
import { formatDate } from '@/utils/formatters';
import { ArrowDownCircle, ArrowUpCircle, PlusCircle, Clock, FileEdit, AlertCircle, RotateCcw } from 'lucide-react';

interface ProductHistoryModalProps {
  product: Producto | null;
  isOpen: boolean;
  onClose: () => void;
  cachedMovements?: Movimiento[];
}

export const ProductHistoryModal: React.FC<ProductHistoryModalProps> = ({
  product,
  isOpen,
  onClose,
  cachedMovements,
}) => {
  const [activeTab, setActiveTab] = useState<'movimientos' | 'ediciones'>('movimientos');
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [ediciones, setEdiciones] = useState<HistorialItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [movError, setMovError] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    if (!product) return;
    setLoading(true);
    setMovError(null);
    setEditError(null);

    const [movRes, editRes] = await Promise.allSettled([
      getProductMovements(product.id, cachedMovements),
      getProductEdits(product.id),
    ]);

    if (movRes.status === 'fulfilled') {
      setMovimientos(movRes.value);
    } else {
      setMovimientos([]);
      setMovError(movRes.reason instanceof Error ? movRes.reason.message : 'No se pudieron cargar los movimientos.');
    }

    if (editRes.status === 'fulfilled') {
      setEdiciones(editRes.value);
    } else {
      setEdiciones([]);
      setEditError(editRes.reason instanceof Error ? editRes.reason.message : 'No se pudo cargar el historial de cambios.');
    }

    setLoading(false);
  }, [product, cachedMovements]);

  useEffect(() => {
    if (product && isOpen) {
      loadHistory();
    }
  }, [product, isOpen, loadHistory]);

  if (!product) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Historial: ${product.nombre}`}
      maxWidth="lg"
    >
      <div className="flex flex-col gap-4">
        {/* Pestañas */}
        <div className="flex border-b border-slate-200 gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('movimientos')}
            className={`pb-2.5 min-h-11 text-sm font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
              activeTab === 'movimientos'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Clock className="w-4 h-4" />
            Movimientos de Stock ({movimientos.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ediciones')}
            className={`pb-2.5 min-h-11 text-sm font-bold flex items-center gap-2 border-b-2 transition-all cursor-pointer ${
              activeTab === 'ediciones'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileEdit className="w-4 h-4" />
            Historial de cambios ({ediciones.length})
          </button>
        </div>

        {loading ? (
          <Spinner text="Cargando historial..." />
        ) : (
          <div className="max-h-96 overflow-y-auto">
            {activeTab === 'movimientos' ? (
              movError ? (
                <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-center space-y-3">
                  <div className="flex items-center justify-center gap-2 text-rose-800 font-semibold text-sm">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>No se pudieron consultar los movimientos</span>
                  </div>
                  <p className="text-xs text-rose-700">{movError}</p>
                  <Button variant="outline" size="sm" onClick={loadHistory}>
                    Reintentar
                  </Button>
                </div>
              ) : movimientos.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-sm font-medium">
                  No hay movimientos registrados para este producto.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {movimientos.map((m) => {
                    const isEntrada = m.tipo === 'entrada' || m.tipo === 'ajuste_positivo';
                    const isCreacion = m.tipo === 'creacion';
                    const isReversion = m.tipo === 'reversion';

                    return (
                      <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-sm hover:bg-slate-50/50 rounded-xl px-2 transition-colors">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex-shrink-0">
                            {isReversion ? (
                              <RotateCcw className="w-5 h-5 text-amber-600" />
                            ) : isEntrada ? (
                              <ArrowDownCircle className="w-5 h-5 text-emerald-600" />
                            ) : isCreacion ? (
                              <PlusCircle className="w-5 h-5 text-indigo-600" />
                            ) : (
                              <ArrowUpCircle className="w-5 h-5 text-rose-600" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900 capitalize">
                                {m.tipo.replace('_', ' ')}
                              </span>
                              {m.revertido && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                                  Revertido
                                </span>
                              )}
                            </div>
                            {m.nota && (
                              <p className="text-xs text-slate-600 [overflow-wrap:anywhere]">{m.nota}</p>
                            )}
                            <span className="text-[11px] text-slate-500 font-medium">
                              {formatDate(m.fecha)} · {m.usuario ? m.usuario.split('@')[0] : 'Sistema'}
                              {m.stockAnterior !== undefined && m.stockPosterior !== undefined && (
                                <> · Stock: {m.stockAnterior} → {m.stockPosterior}</>
                              )}
                            </span>
                          </div>
                        </div>

                        <div className="text-right font-mono font-bold text-sm shrink-0">
                          <span className={isReversion ? 'text-amber-700' : isEntrada ? 'text-emerald-600' : isCreacion ? 'text-indigo-600' : 'text-rose-600'}>
                            {isEntrada ? '+' : isCreacion || isReversion ? '' : '−'}
                            {m.cantidad}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : editError ? (
              <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-center space-y-3">
                <div className="flex items-center justify-center gap-2 text-rose-800 font-semibold text-sm">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>No se pudo consultar el historial de cambios</span>
                </div>
                <p className="text-xs text-rose-700">{editError}</p>
                <Button variant="outline" size="sm" onClick={loadHistory}>
                  Reintentar
                </Button>
              </div>
            ) : ediciones.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm font-medium">
                No hay registros de cambios para este producto.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {ediciones.map((ed) => (
                  <div key={ed.id} className="py-3 text-xs flex flex-col gap-1 hover:bg-slate-50/50 rounded-xl px-2 transition-colors">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-slate-800 capitalize bg-slate-100 px-2 py-0.5 rounded border border-slate-200/60">
                        {ed.tipo}
                      </span>
                      <span className="text-slate-500 font-medium">
                        {formatDate(ed.fecha)} · {ed.usuario ? ed.usuario.split('@')[0] : 'Sistema'}
                      </span>
                    </div>

                    {ed.tipo === 'ajuste' && ed.cantidadAnterior !== undefined && (
                      <p className="text-slate-700 font-medium">
                        Ajuste de stock: <strong>{ed.cantidadAnterior}</strong> → <strong>{ed.cantidadNueva}</strong>
                        {ed.motivo ? ` (Motivo: ${ed.motivo})` : ''}
                      </p>
                    )}

                    {ed.datosNuevos && (
                      <div className="text-slate-700 space-y-0.5 pl-2.5 border-l-2 border-indigo-200 mt-1">
                        {Object.keys(ed.datosNuevos).map((k) => {
                          const ant = ed.datosAnteriores?.[k];
                          const nue = ed.datosNuevos?.[k];
                          if (nue !== undefined && k !== 'fechaEdicion' && (ant === undefined || String(ant) !== String(nue))) {
                            return (
                              <div key={k}>
                                <span className="font-semibold capitalize text-slate-600">{k.replace('_', ' ')}:</span>{' '}
                                {ant !== undefined ? <>{String(ant)} → </> : null}
                                <strong className="text-indigo-600">{String(nue)}</strong>
                              </div>
                            );
                          }
                          return null;
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end pt-3 border-t border-slate-100">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      </div>
    </Modal>
  );
};
