import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import type { Producto } from '@/types/product';
import { MAX_ITEMS_PER_BOX } from '@/types/logistics';
import { LogisticsProductPicker } from '@/components/logistics/LogisticsProductPicker';
import { formatBrandLabel } from '@/utils/brand';
import { generateOperationId } from '@/services/operationId';
import { useToast } from '@/context/ToastContext';
import type { MultiDirectIncomeResponse } from '@/services/supabase/inventorySupabaseService';
import {
  Trash2,
  PackagePlus,
  Plus,
  Minus,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  History,
  RotateCcw,
} from 'lucide-react';

export interface MultiDirectIncomeCartItem {
  productoId: string;
  productoNombre: string;
  productoCodigo: string;
  productoMarca?: string;
  cantidad: number;
}

interface MultiDirectIncomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Producto[];
  onConfirmIncome: (params: {
    items: { productoId: string; cantidad: number }[];
    observaciones?: string;
    operationId: string;
  }) => Promise<MultiDirectIncomeResponse>;
  onViewMovements?: () => void;
}

export const MultiDirectIncomeModal: React.FC<MultiDirectIncomeModalProps> = ({
  isOpen,
  onClose,
  products,
  onConfirmIncome,
  onViewMovements,
}) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [selectedProd, setSelectedProd] = useState<Producto | null>(null);
  const [qtyStr, setQtyStr] = useState('');
  const [cart, setCart] = useState<MultiDirectIncomeCartItem[]>([]);
  const [observaciones, setObservaciones] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [completedResult, setCompletedResult] = useState<MultiDirectIncomeResponse | null>(null);
  const [operationId, setOperationId] = useState(() => generateOperationId('inc'));
  const submittingRef = useRef(false);

  const resetForm = () => {
    setSearch('');
    setSelectedProd(null);
    setQtyStr('');
    setCart([]);
    setObservaciones('');
    setConfirmDiscard(false);
    setCompletedResult(null);
    setOperationId(generateOperationId('inc'));
    submittingRef.current = false;
  };

  useEffect(() => {
    if (isOpen) {
      resetForm();
    }
  }, [isOpen]);

  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const addProductWithQty = (prod: Producto, qty: number) => {
    if (prod.archivado || prod.unificadoEnId) {
      showToast(`"${prod.nombre}" está archivado o unificado y no admite ingresos.`, 'error');
      return;
    }
    const existing = cart.find((c) => c.productoId === prod.id);
    const totalRequested = (existing?.cantidad || 0) + qty;

    if (existing) {
      setCart(cart.map((c) => (c.productoId === prod.id ? { ...c, cantidad: totalRequested } : c)));
      showToast(`Sumaste +${qty} a "${prod.nombre}" (total +${totalRequested} u.)`, 'info');
    } else {
      if (cart.length >= MAX_ITEMS_PER_BOX) {
        showToast(`Máximo ${MAX_ITEMS_PER_BOX} productos por ingreso directo`, 'warning');
        return;
      }
      setCart([
        ...cart,
        {
          productoId: prod.id,
          productoNombre: prod.nombre,
          productoCodigo: prod.codigo || '',
          ...(prod.marca ? { productoMarca: prod.marca } : {}),
          cantidad: qty,
        },
      ]);
    }
    setSearch('');
    setSelectedProd(null);
    setQtyStr('');
    setConfirmDiscard(false);
  };

  const handleAdd = () => {
    if (!selectedProd) {
      showToast('Seleccioná un producto', 'warning');
      return;
    }
    const qty = parseInt(qtyStr, 10);
    if (!qtyStr.trim() || Number.isNaN(qty) || qty <= 0) {
      showToast('Ingresá una cantidad entera mayor a 0', 'warning');
      return;
    }
    addProductWithQty(selectedProd, qty);
  };

  const handleConfirm = async () => {
    if (submittingRef.current) return;
    if (cart.length === 0) {
      showToast('Agregá al menos un producto al ingreso', 'warning');
      return;
    }
    const invalidItem = cart.find((item) => !Number.isInteger(item.cantidad) || item.cantidad <= 0);
    if (invalidItem) {
      showToast(`Revisá la cantidad de "${invalidItem.productoNombre}": debe ser mayor a 0.`, 'error');
      return;
    }

    try {
      submittingRef.current = true;
      setLoading(true);
      const res = await onConfirmIncome({
        items: cart.map((item) => ({ productoId: item.productoId, cantidad: item.cantidad })),
        observaciones: observaciones.trim() || undefined,
        operationId,
      });
      setCompletedResult(res);
      showToast(
        `Ingreso ${res.codigo} confirmado (+${res.totalUnits} u. en ${res.itemCount} producto${res.itemCount === 1 ? '' : 's'})`,
        'success'
      );
    } catch (err: any) {
      showToast(
        err?.message ||
          'No se pudo confirmar el ingreso. Tu código de operación se conserva para reintentar sin duplicar.',
        'error'
      );
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const requestClose = () => {
    if (loading) return;
    if (completedResult) {
      onClose();
      return;
    }
    if (cart.length > 0 && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const totalUnits = cart.reduce((acc, item) => acc + item.cantidad, 0);

  return (
    <Modal isOpen={isOpen} onClose={requestClose} title="Ingreso Directo al Depósito" maxWidth="2xl">
      {completedResult ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-emerald-950">
                Ingreso {completedResult.codigo} confirmado en el depósito
              </p>
              <p className="text-xs text-emerald-900 mt-0.5">
                Se acreditaron <strong>+{completedResult.totalUnits} unidades</strong> en{' '}
                <strong>
                  {completedResult.itemCount} producto{completedResult.itemCount === 1 ? '' : 's'}
                </strong>
                {completedResult.idempotent ? ' (operación ya confirmada previamente).' : '.'}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 flex items-center justify-between border-b border-slate-100">
              <span>Stock actualizado (confirmado por servidor)</span>
              <span className="font-mono text-emerald-700">{completedResult.codigo}</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-[42dvh] overflow-y-auto">
              {completedResult.results.map((r) => (
                <div
                  key={r.movimientoId || r.productoId}
                  className="p-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <p className="font-semibold text-slate-900 leading-snug">{r.productoNombre}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      <span className="font-semibold text-indigo-700">
                        {r.productoMarca?.trim() ? formatBrandLabel(r.productoMarca) : 'Sin marca'}
                      </span>
                      {' · '}
                      <span className="font-mono">{r.productoCodigo || 'Sin código'}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-xs tabular-nums">
                    <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-1 font-bold text-emerald-800">
                      +{r.cantidad}
                    </span>
                    <span className="text-slate-600 inline-flex items-center gap-1 font-medium">
                      {r.stockAnterior} <ArrowRight className="w-3 h-3 text-slate-400" />{' '}
                      <strong className="text-slate-950">{r.stockPosterior}</strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={resetForm}
              icon={<RotateCcw className="w-4 h-4" />}
            >
              Registrar otro ingreso
            </Button>
            {onViewMovements && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  onClose();
                  onViewMovements();
                }}
                icon={<History className="w-4 h-4" />}
              >
                Ver movimientos
              </Button>
            )}
            <Button type="button" onClick={onClose}>
              Finalizar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-950 p-3 text-sm">
            <PackagePlus className="h-5 w-5 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
            <div>
              <p className="font-semibold">Registrá mercadería que ya está físicamente en el depósito.</p>
              <p className="text-xs text-emerald-900 mt-0.5">
                Esta operación aumenta inmediatamente el stock del depósito.
              </p>
            </div>
          </div>

          {confirmDiscard && (
            <div
              role="alert"
              className="rounded-2xl border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950"
            >
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Tenés {cart.length} producto{cart.length === 1 ? '' : 's'} cargado{cart.length === 1 ? '' : 's'} en el
                ingreso. ¿Querés salir sin confirmar?
              </span>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setConfirmDiscard(false)}>
                  Seguir cargando
                </Button>
                <Button type="button" size="sm" variant="danger" onClick={onClose}>
                  Descartar ingreso
                </Button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <div className="space-y-3">
              <LogisticsProductPicker
                products={products}
                search={search}
                selected={selectedProd}
                quantity={qtyStr}
                mode="income"
                onSearch={setSearch}
                onSelect={setSelectedProd}
                onQuantity={setQtyStr}
                onAdd={handleAdd}
                onQuickAddOne={(p) => addProductWithQty(p, 1)}
              />

              <Input
                label="Origen / Observación (Opcional)"
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Ej: Compra proveedor Candela, remito 0045..."
              />
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 flex flex-wrap gap-1.5 justify-between border-b border-slate-100">
                <span>
                  Productos a ingresar ({cart.length}/{MAX_ITEMS_PER_BOX})
                </span>
                <span className="tabular-nums text-emerald-700">+{totalUnits} unidades</span>
              </div>
              {cart.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  Buscá un artículo a la izquierda y agregalo con <strong>Enter</strong> o <strong>+1</strong>.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 lg:max-h-[42dvh] lg:overflow-y-auto">
                  {cart.map((item) => {
                    const live = prodMap.get(item.productoId);
                    const disp = live?.cantidad ?? 0;
                    const resultEst = disp + item.cantidad;
                    return (
                      <div key={item.productoId} className="p-3 flex flex-col gap-2 text-sm">
                        <p className="font-semibold text-slate-900 leading-snug break-words">
                          {item.productoNombre}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs text-slate-600">
                              <span className="font-semibold text-indigo-700">
                                {item.productoMarca?.trim() ? formatBrandLabel(item.productoMarca) : 'Sin marca'}
                              </span>
                              {' · '}
                              <span className="font-mono">{item.productoCodigo || 'Sin código'}</span>
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                              Disponible: <strong>{disp}</strong> → Estimado:{' '}
                              <strong className="text-emerald-800">{resultEst}</strong>
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              aria-label={`Restar 1 al ingreso de ${item.productoNombre}`}
                              disabled={item.cantidad <= 1}
                              onClick={() =>
                                setCart(
                                  cart.map((x) =>
                                    x.productoId === item.productoId
                                      ? { ...x, cantidad: Math.max(1, x.cantidad - 1) }
                                      : x
                                  )
                                )
                              }
                              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              inputMode="numeric"
                              aria-label={`Cantidad a ingresar de ${item.productoNombre}`}
                              min={1}
                              value={item.cantidad}
                              onChange={(e) => {
                                const parsed = parseInt(e.target.value, 10);
                                if (!Number.isNaN(parsed) && parsed >= 1) {
                                  setCart(
                                    cart.map((x) =>
                                      x.productoId === item.productoId ? { ...x, cantidad: parsed } : x
                                    )
                                  );
                                }
                              }}
                              className="min-h-9 w-16 rounded-xl border border-emerald-200 px-1.5 py-1 text-center font-mono font-bold text-emerald-700"
                            />
                            <button
                              type="button"
                              aria-label={`Sumar 1 al ingreso de ${item.productoNombre}`}
                              onClick={() =>
                                setCart(
                                  cart.map((x) =>
                                    x.productoId === item.productoId ? { ...x, cantidad: x.cantidad + 1 } : x
                                  )
                                )
                              }
                              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Quitar ${item.productoNombre} del ingreso`}
                              onClick={() => setCart(cart.filter((x) => x.productoId !== item.productoId))}
                              className="grid h-9 w-9 place-items-center rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="sticky bottom-0 -mx-5 -mb-5 border-t border-slate-200 bg-white/95 backdrop-blur px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-xs text-slate-600 tabular-nums">
              <strong className="text-slate-900">
                {cart.length} producto{cart.length === 1 ? '' : 's'}
              </strong>{' '}
              · <strong className="text-emerald-700">+{totalUnits} unidades</strong>
            </div>
            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
              <Button type="button" variant="outline" onClick={requestClose} disabled={loading}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="primary"
                className="bg-emerald-600 hover:bg-emerald-700 focus:ring-emerald-500"
                onClick={handleConfirm}
                disabled={cart.length === 0 || loading}
                loading={loading}
              >
                {totalUnits > 0
                  ? `Confirmar ingreso de ${totalUnits} unidad${totalUnits === 1 ? '' : 'es'}`
                  : 'Confirmar ingreso'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
};
