import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Producto } from '@/types/product';
import { RetiroItem, MAX_ITEMS_PER_BOX } from '@/types/logistics';
import { LogisticsProductPicker } from './LogisticsProductPicker';
import { formatBrandLabel } from '@/utils/brand';
import { generateOperationId } from '@/services/operationId';
import { useToast } from '@/context/ToastContext';
import {
  Trash2,
  ShoppingCart,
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

interface CompletedWithdrawalResult {
  id: string;
  codigo: string;
  items: {
    productoId: string;
    productoNombre: string;
    productoCodigo: string;
    productoMarca?: string;
    cantidad: number;
    stockAnterior: number;
    stockRestante: number;
  }[];
  totalUnits: number;
}

interface MultiWithdrawalModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Producto[];
  onConfirmWithdrawal: (params: {
    items: RetiroItem[];
    observaciones?: string;
    operationId: string;
  }) => Promise<{ id: string; codigo: string }>;
  onViewMovements?: () => void;
}

export const MultiWithdrawalModal: React.FC<MultiWithdrawalModalProps> = ({
  isOpen,
  onClose,
  products,
  onConfirmWithdrawal,
  onViewMovements,
}) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [selectedProd, setSelectedProd] = useState<Producto | null>(null);
  const [qtyStr, setQtyStr] = useState('');
  const [cart, setCart] = useState<RetiroItem[]>([]);
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [observaciones, setObservaciones] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [completedResult, setCompletedResult] = useState<CompletedWithdrawalResult | null>(null);
  const [mobileTab, setMobileTab] = useState<'search' | 'cart'>('search');
  const [operationId, setOperationId] = useState(() => generateOperationId('ret'));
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
    setOperationId(generateOperationId('ret'));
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

  // Validación reactiva por producto (incluye cambios concurrentes de stock en vivo)
  const itemErrors = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of cart) {
      const live = prodMap.get(item.productoId);
      const disp = live?.cantidad ?? 0;
      const raw = qtyDrafts[item.productoId] ?? String(item.cantidad);
      if (raw.trim() === '') {
        map[item.productoId] = `Ingresá una cantidad (disponibles: ${disp} u.)`;
        continue;
      }
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        map[item.productoId] = 'La cantidad debe ser mayor a 0.';
        continue;
      }
      if (disp <= 0) {
        map[item.productoId] = 'Sin stock disponible en el depósito. Quitalo de la lista.';
        continue;
      }
      if (parsed > disp) {
        map[item.productoId] = `Supera el stock disponible (disponibles: ${disp} u.)`;
      }
    }
    return map;
  }, [cart, qtyDrafts, prodMap]);

  const hasInvalidItems = Object.keys(itemErrors).length > 0;

  const addProductWithQty = (prod: Producto, qty: number) => {
    const stockDisp = prod.cantidad ?? 0;
    const existing = cart.find((c) => c.productoId === prod.id);
    const totalRequested = (existing?.cantidad || 0) + qty;
    if (stockDisp <= 0) {
      showToast(`"${prod.nombre}" no tiene stock disponible para retirar.`, 'error');
      return;
    }
    if (totalRequested > stockDisp) {
      showToast(`Stock insuficiente de "${prod.nombre}". Disponible: ${stockDisp} u.`, 'error');
      return;
    }

    if (existing) {
      setCart(cart.map((c) => (c.productoId === prod.id ? { ...c, cantidad: totalRequested } : c)));
      setQtyDrafts((prev) => ({ ...prev, [prod.id]: String(totalRequested) }));
    } else {
      if (cart.length >= MAX_ITEMS_PER_BOX) {
        showToast(`Máximo ${MAX_ITEMS_PER_BOX} productos por retiro`, 'warning');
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
      showToast('Ingresá una cantidad válida mayor a 0', 'warning');
      return;
    }
    addProductWithQty(selectedProd, qty);
    setSearch('');
  };

  const setItemQuantity = (productoId: string, nextQty: number) => {
    setCart((prev) => prev.map((x) => (x.productoId === productoId ? { ...x, cantidad: nextQty } : x)));
    setQtyDrafts((prev) => ({ ...prev, [productoId]: String(nextQty) }));
  };

  const handleDraftChange = (item: RetiroItem, raw: string) => {
    if (!/^\d*$/.test(raw)) return;
    // Jamás ignorar silenciosamente: siempre reflejar el valor tipeado y validar inline
    setQtyDrafts((prev) => ({ ...prev, [item.productoId]: raw }));
    const parsed = parseInt(raw, 10);
    if (raw.trim() !== '' && !Number.isNaN(parsed) && parsed > 0) {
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
      showToast('Agregá al menos un producto al retiro', 'warning');
      return;
    }
    if (hasInvalidItems) {
      setMobileTab('cart');
      showToast('Corregí las cantidades que superan el stock disponible antes de confirmar.', 'error');
      return;
    }

    // Snapshot de stock previo antes de enviar al servidor
    const snapshotBefore = cart.map((item) => {
      const live = prodMap.get(item.productoId);
      const stockAnterior = live?.cantidad ?? 0;
      return {
        ...item,
        stockAnterior,
        stockRestante: Math.max(0, stockAnterior - item.cantidad),
      };
    });

    try {
      submittingRef.current = true;
      setLoading(true);
      const res = await onConfirmWithdrawal({ items: cart, observaciones: observaciones.trim() || undefined, operationId });
      setCompletedResult({
        id: res.id,
        codigo: res.codigo,
        items: snapshotBefore,
        totalUnits: snapshotBefore.reduce((acc, it) => acc + it.cantidad, 0),
      });
      showToast(`Retiro ${res.codigo} confirmado y descontado del depósito`, 'success');
    } catch (err: any) {
      showToast(
        err.message ||
          'No se pudo confirmar el retiro. Tu código de operación se conserva para reintentar sin duplicar.',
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
      title={completedResult ? `Retiro ${completedResult.codigo} confirmado` : 'Retiro Múltiple del Depósito'}
      maxWidth={completedResult ? 'xl' : '2xl'}
    >
      {completedResult ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-emerald-950">
                Retiro {completedResult.codigo} confirmado y descontado del depósito
              </p>
              <p className="text-xs text-emerald-900 mt-0.5">
                Se descontaron <strong>−{completedResult.totalUnits} unidades</strong> en{' '}
                <strong>
                  {completedResult.items.length} producto{completedResult.items.length === 1 ? '' : 's'}
                </strong>
                .
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 flex items-center justify-between border-b border-slate-100">
              <span>Productos retirados</span>
              <span className="font-mono text-rose-700">{completedResult.codigo}</span>
            </div>
            <div className="divide-y divide-slate-100 max-h-[42dvh] overflow-y-auto">
              {completedResult.items.map((r) => {
                const liveNow = prodMap.get(r.productoId);
                const stockFinal = liveNow ? liveNow.cantidad : r.stockRestante;
                return (
                  <div
                    key={r.productoId}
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
                      <span className="rounded-lg bg-rose-50 border border-rose-200 px-2 py-1 font-bold text-rose-700">
                        −{r.cantidad}
                      </span>
                      <span className="text-slate-600 inline-flex items-center gap-1 font-medium">
                        {r.stockAnterior} <ArrowRight className="w-3 h-3 text-slate-400" />{' '}
                        <strong className="text-slate-950">{stockFinal}</strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={resetForm}
              icon={<RotateCcw className="w-4 h-4" />}
            >
              Registrar otro retiro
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
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/90 text-rose-950 px-3 py-2 text-xs sm:text-sm">
            <ShoppingCart className="h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
            <p className="leading-snug">
              <strong>El retiro descuenta stock al confirmar.</strong> Agregá solo los productos que salen físicamente del depósito.
            </p>
          </div>

          {confirmDiscard && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950"
            >
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Tenés {cart.length} producto{cart.length === 1 ? '' : 's'} en el carrito de retiro. ¿Salir sin confirmar?
              </span>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setConfirmDiscard(false)}>
                  Seguir cargando
                </Button>
                <Button type="button" size="sm" variant="danger" onClick={onClose}>
                  Descartar retiro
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
                mobileTab === 'search' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              Buscar productos
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('cart')}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                mobileTab === 'cart' ? 'bg-white text-rose-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              A retirar ({cart.length} · −{totalUnits} u.)
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-3.5 items-start">
            <div className={`space-y-2.5 ${mobileTab === 'cart' ? 'hidden lg:block' : ''}`}>
              <LogisticsProductPicker
                products={products}
                search={search}
                selected={selectedProd}
                quantity={qtyStr}
                mode="withdrawal"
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
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-rose-700 py-1 px-2 rounded-lg hover:bg-rose-50/70 transition-colors cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    + Agregar destino / observación
                  </button>
                ) : (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">Destino / Observación</span>
                      <button
                        type="button"
                        onClick={() => setShowNotes(false)}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Ocultar <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <Input
                      aria-label="Destino / Observación (Opcional)"
                      value={observaciones}
                      onChange={(e) => setObservaciones(e.target.value)}
                      placeholder="Ej: Reposición mostrador ferretería..."
                    />
                  </div>
                )}
              </div>
            </div>

            <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-white ${mobileTab === 'search' ? 'hidden lg:block' : ''}`}>
              <div className="bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 flex flex-wrap gap-1.5 justify-between border-b border-slate-100">
                <span>Carrito de retiro ({cart.length}/{MAX_ITEMS_PER_BOX})</span>
                <span className="tabular-nums text-rose-700">−{totalUnits} unidades</span>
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
                    const resultEst = disp - displayQty;
                    const rowError = itemErrors[item.productoId];
                    return (
                      <div
                        key={item.productoId}
                        className={`px-3 py-2 flex flex-col gap-1.5 text-sm ${rowError ? 'bg-rose-50/70' : ''}`}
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
                              Disponible: <strong>{disp}</strong> · Retirar: <strong>{displayQty}</strong> · Quedan:{' '}
                              <strong className={resultEst < 0 ? 'text-rose-700' : 'text-emerald-800'}>
                                {resultEst}
                              </strong>
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Restar 1 al retiro de ${item.productoNombre}`}
                              disabled={item.cantidad <= 1}
                              onClick={() => setItemQuantity(item.productoId, Math.max(1, item.cantidad - 1))}
                              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Cantidad a retirar de ${item.productoNombre}`}
                              value={draft}
                              onChange={(e) => handleDraftChange(item, e.target.value)}
                              className={`h-8 w-14 rounded-lg border px-1.5 text-center font-mono text-sm font-bold ${
                                rowError
                                  ? 'border-rose-500 bg-white text-rose-700 ring-1 ring-rose-300'
                                  : 'border-rose-200 bg-white text-rose-700'
                              }`}
                            />
                            <button
                              type="button"
                              aria-label={`Sumar 1 al retiro de ${item.productoNombre}`}
                              disabled={item.cantidad >= disp}
                              onClick={() => setItemQuantity(item.productoId, Math.min(disp, item.cantidad + 1))}
                              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeItem(item.productoId)}
                              aria-label={`Quitar ${item.productoNombre}`}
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

          {/* Pie fijo compacto */}
          <div className="sticky bottom-0 bg-white pt-2.5 border-t border-slate-200 flex items-center justify-between gap-2">
            <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2 min-w-0">
              <span className="text-xs font-bold text-slate-800 tabular-nums truncate">
                {cart.length} prod. · <span className="text-rose-700">−{totalUnits} u.</span>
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
              variant="danger"
              onClick={handleConfirm}
              loading={loading}
              disabled={cart.length === 0 || hasInvalidItems}
              icon={<ShoppingCart className="w-4 h-4" />}
              className="shrink-0"
            >
              {totalUnits > 0 ? `Confirmar Retiro (−${totalUnits} u.)` : 'Confirmar Retiro Físico'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
