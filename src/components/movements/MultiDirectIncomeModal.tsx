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
  MessageSquarePlus,
  ChevronUp,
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
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [observaciones, setObservaciones] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [completedResult, setCompletedResult] = useState<MultiDirectIncomeResponse | null>(null);
  const [mobileTab, setMobileTab] = useState<'search' | 'cart'>('search');
  const [operationId, setOperationId] = useState(() => generateOperationId('inc'));
  const submittingRef = useRef(false);

  const resetForm = () => {
    setSearch('');
    setSelectedProd(null);
    setQtyStr('');
    setCart([]);
    setQtyDrafts({});
    setObservaciones('');
    setShowNotes(false);
    setConfirmDiscard(false);
    setCompletedResult(null);
    setMobileTab('search');
    setOperationId(generateOperationId('inc'));
    submittingRef.current = false;
  };

  useEffect(() => {
    if (isOpen) {
      resetForm();
    }
  }, [isOpen]);

  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const cartQuantities = useMemo(
    () => Object.fromEntries(cart.map((c) => [c.productoId, c.cantidad])),
    [cart]
  );

  const itemErrors = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of cart) {
      const raw = qtyDrafts[item.productoId] ?? String(item.cantidad);
      if (raw.trim() === '') {
        map[item.productoId] = 'Ingresá una cantidad mayor a 0.';
        continue;
      }
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        map[item.productoId] = 'La cantidad debe ser un número entero mayor a 0.';
      }
    }
    return map;
  }, [cart, qtyDrafts]);

  const hasInvalidItems = Object.keys(itemErrors).length > 0;

  const addProductWithQty = (prod: Producto, qty: number) => {
    if (prod.archivado || prod.unificadoEnId) {
      showToast(`"${prod.nombre}" está archivado o unificado y no admite ingresos.`, 'error');
      return;
    }
    const existing = cart.find((c) => c.productoId === prod.id);
    const totalRequested = (existing?.cantidad || 0) + qty;

    if (existing) {
      setCart(cart.map((c) => (c.productoId === prod.id ? { ...c, cantidad: totalRequested } : c)));
      setQtyDrafts((prev) => ({ ...prev, [prod.id]: String(totalRequested) }));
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
      setQtyDrafts((prev) => ({ ...prev, [prod.id]: String(qty) }));
    }
    setSelectedProd(null);
    setSearch('');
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
    setSearch('');
  };

  const setItemQuantity = (productoId: string, nextQty: number) => {
    setCart((prev) => prev.map((x) => (x.productoId === productoId ? { ...x, cantidad: nextQty } : x)));
    setQtyDrafts((prev) => ({ ...prev, [productoId]: String(nextQty) }));
  };

  const handleDraftChange = (item: MultiDirectIncomeCartItem, raw: string) => {
    if (!/^\d*$/.test(raw)) return;
    setQtyDrafts((prev) => ({ ...prev, [item.productoId]: raw }));
    const parsed = parseInt(raw, 10);
    if (raw.trim() !== '' && !Number.isNaN(parsed) && parsed >= 1) {
      setCart((prev) => prev.map((x) => (x.productoId === item.productoId ? { ...x, cantidad: parsed } : x)));
    }
  };

  const removeItem = (productoId: string) => {
    setCart((prev) => prev.filter((x) => x.productoId !== productoId));
    setQtyDrafts((prev) => {
      const next = { ...prev };
      delete next[productoId];
      return next;
    });
  };

  const handleConfirm = async () => {
    if (submittingRef.current) return;
    if (cart.length === 0) {
      showToast('Agregá al menos un producto al ingreso', 'warning');
      return;
    }
    if (hasInvalidItems) {
      setMobileTab('cart');
      showToast('Revisá las cantidades marcadas antes de confirmar.', 'error');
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
    <Modal
      isOpen={isOpen}
      onClose={requestClose}
      title={completedResult ? `Ingreso ${completedResult.codigo} confirmado` : 'Ingreso Directo al Depósito'}
      maxWidth={completedResult ? 'xl' : '2xl'}
    >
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
                  <div className="min-w-0 flex-1 break-words">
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
        <div className="flex flex-col gap-3">
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 text-emerald-950 px-3 py-2 text-xs sm:text-sm">
            <PackagePlus className="h-4 w-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
            <div>
              <p className="font-semibold leading-snug">Registrá mercadería que ya está físicamente en el depósito.</p>
              <p className="text-[11px] sm:text-xs text-emerald-900">
                Esta operación aumenta inmediatamente el stock del depósito.
              </p>
            </div>
          </div>

          {confirmDiscard && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950"
            >
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Tenés {cart.length} producto{cart.length === 1 ? '' : 's'} cargado{cart.length === 1 ? '' : 's'}. ¿Salir sin confirmar?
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

          {/* Conmutador móvil compacto */}
          <div className="grid grid-cols-2 gap-1.5 lg:hidden bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setMobileTab('search')}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mobileTab === 'search' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              Buscar productos
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('cart')}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                mobileTab === 'cart' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              A ingresar ({cart.length} · +{totalUnits} u.)
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-3.5 items-start">
            <div className={`space-y-2.5 ${mobileTab === 'cart' ? 'hidden lg:block' : ''}`}>
              <LogisticsProductPicker
                products={products}
                search={search}
                selected={selectedProd}
                quantity={qtyStr}
                mode="income"
                cartQuantities={cartQuantities}
                onSearch={setSearch}
                onSelect={setSelectedProd}
                onQuantity={setQtyStr}
                onAdd={handleAdd}
                onQuickAdd={addProductWithQty}
              />

              <div className="pt-0.5">
                {!showNotes ? (
                  <button
                    type="button"
                    onClick={() => setShowNotes(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 py-1 px-2 rounded-lg hover:bg-emerald-50/70 transition-colors cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    + Agregar origen / observación
                  </button>
                ) : (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">Origen / Observación</span>
                      <button
                        type="button"
                        onClick={() => setShowNotes(false)}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Ocultar <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <Input
                      aria-label="Origen / Observación (Opcional)"
                      value={observaciones}
                      onChange={(e) => setObservaciones(e.target.value)}
                      placeholder="Ej: Compra proveedor Candela, remito 0045..."
                    />
                  </div>
                )}
              </div>
            </div>

            <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-white ${mobileTab === 'search' ? 'hidden lg:block' : ''}`}>
              <div className="bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 flex flex-wrap gap-1.5 justify-between border-b border-slate-100">
                <span>
                  Productos a ingresar ({cart.length}/{MAX_ITEMS_PER_BOX})
                </span>
                <span className="tabular-nums text-emerald-700">+{totalUnits} unidades</span>
              </div>
              {cart.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  Buscá un artículo y sumalo con <strong>+1</strong>, <strong>+5</strong> o <strong>+10</strong>.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[52dvh] lg:max-h-[58dvh] overflow-y-auto">
                  {cart.map((item) => {
                    const live = prodMap.get(item.productoId);
                    const disp = live?.cantidad ?? 0;
                    const draft = qtyDrafts[item.productoId] ?? String(item.cantidad);
                    const parsedDraft = parseInt(draft, 10);
                    const displayQty = !Number.isNaN(parsedDraft) && draft.trim() !== '' ? parsedDraft : 0;
                    const resultEst = disp + displayQty;
                    const rowError = itemErrors[item.productoId];
                    return (
                      <div
                        key={item.productoId}
                        className={`px-3 py-2 flex flex-col gap-1.5 text-sm ${rowError ? 'bg-rose-50/50' : ''}`}
                      >
                        <p className="font-semibold text-slate-900 leading-snug break-words text-[13px]">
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
                            <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                              Disponible: <strong>{disp}</strong> → Estimado:{' '}
                              <strong className="text-emerald-800">{resultEst}</strong>
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Restar 1 al ingreso de ${item.productoNombre}`}
                              disabled={item.cantidad <= 1}
                              onClick={() => setItemQuantity(item.productoId, Math.max(1, item.cantidad - 1))}
                              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Cantidad a ingresar de ${item.productoNombre}`}
                              value={draft}
                              onChange={(e) => handleDraftChange(item, e.target.value)}
                              className={`h-8 w-14 rounded-lg border px-1.5 text-center font-mono text-sm font-bold ${
                                rowError
                                  ? 'border-rose-400 bg-white text-rose-700'
                                  : 'border-emerald-200 bg-white text-emerald-700'
                              }`}
                            />
                            <button
                              type="button"
                              aria-label={`Sumar 1 al ingreso de ${item.productoNombre}`}
                              onClick={() => setItemQuantity(item.productoId, item.cantidad + 1)}
                              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Quitar ${item.productoNombre} del ingreso`}
                              onClick={() => removeItem(item.productoId)}
                              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        {rowError && (
                          <p role="alert" className="text-[11px] font-semibold text-rose-700">
                            {rowError}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="sticky bottom-0 bg-white pt-2.5 border-t border-slate-200 flex items-center justify-between gap-2">
            <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2 min-w-0">
              <span className="text-xs font-bold text-slate-800 tabular-nums truncate">
                {cart.length} prod. · <span className="text-emerald-700">+{totalUnits} u.</span>
              </span>
              <button
                type="button"
                onClick={requestClose}
                disabled={loading}
                className="text-xs text-slate-500 hover:text-slate-800 font-semibold text-left cursor-pointer disabled:opacity-40"
              >
                Cancelar
              </button>
            </div>
            <Button
              type="button"
              variant="primary"
              className="bg-emerald-600 hover:bg-emerald-700 focus:ring-emerald-500 shrink-0"
              onClick={handleConfirm}
              disabled={cart.length === 0 || hasInvalidItems || loading}
              loading={loading}
            >
              {totalUnits > 0
                ? `Confirmar ingreso de ${totalUnits} unidad${totalUnits === 1 ? '' : 'es'}`
                : 'Confirmar ingreso'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
