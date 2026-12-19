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
import { Trash2, ShoppingCart, Plus, Minus, AlertTriangle } from 'lucide-react';

interface MultiWithdrawalModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Producto[];
  onConfirmWithdrawal: (params: {
    items: RetiroItem[];
    observaciones?: string;
    operationId: string;
  }) => Promise<{ id: string; codigo: string }>;
}

export const MultiWithdrawalModal: React.FC<MultiWithdrawalModalProps> = ({
  isOpen,
  onClose,
  products,
  onConfirmWithdrawal,
}) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [selectedProd, setSelectedProd] = useState<Producto | null>(null);
  const [qtyStr, setQtyStr] = useState('');
  const [cart, setCart] = useState<RetiroItem[]>([]);
  const [observaciones, setObservaciones] = useState('');
  const [loading, setLoading] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [operationId, setOperationId] = useState(() => generateOperationId('ret'));
  const submittingRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setSelectedProd(null);
      setQtyStr('');
      setCart([]);
      setObservaciones('');
      setConfirmDiscard(false);
      setOperationId(generateOperationId('ret'));
      submittingRef.current = false;
    }
  }, [isOpen]);

  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const addProductWithQty = (prod: Producto, qty: number) => {
    const stockDisp = prod.cantidad ?? 0;
    const existing = cart.find((c) => c.productoId === prod.id);
    const totalRequested = (existing?.cantidad || 0) + qty;
    if (totalRequested > stockDisp) {
      showToast(`Stock insuficiente de "${prod.nombre}". Disponible: ${stockDisp}`, 'error');
      return;
    }

    if (existing) {
      setCart(cart.map((c) => (c.productoId === prod.id ? { ...c, cantidad: totalRequested } : c)));
      showToast(`Sumaste +${qty} al retiro de "${prod.nombre}" (total −${totalRequested} u.)`, 'info');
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
    if (!qtyStr.trim() || isNaN(qty) || qty <= 0) {
      showToast('Ingresá una cantidad válida mayor a 0', 'warning');
      return;
    }
    addProductWithQty(selectedProd, qty);
  };

  const handleConfirm = async () => {
    if (submittingRef.current) return;
    if (cart.length === 0) {
      showToast('Agregá al menos un producto al retiro', 'warning');
      return;
    }
    const invalidItem = cart.find((item) => {
      const live = prodMap.get(item.productoId);
      return item.cantidad <= 0 || item.cantidad > (live?.cantidad ?? 0);
    });
    if (invalidItem) {
      showToast(`Revisá la cantidad de "${invalidItem.productoNombre}": supera el stock disponible.`, 'error');
      return;
    }

    try {
      submittingRef.current = true;
      setLoading(true);
      const res = await onConfirmWithdrawal({ items: cart, observaciones, operationId });
      showToast(`Retiro ${res.codigo} confirmado y descontado del depósito`, 'success');
      onClose();
    } catch (err: any) {
      showToast(err.message || 'No se pudo confirmar el retiro. Tu código de operación se conserva para reintentar sin duplicar.', 'error');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const requestClose = () => {
    if (loading) return;
    if (cart.length > 0 && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const totalUnits = cart.reduce((acc, item) => acc + item.cantidad, 0);

  return (
    <Modal isOpen={isOpen} onClose={requestClose} title="Retiro Múltiple del Depósito" maxWidth="2xl">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 text-rose-950 p-3 text-sm">
          <ShoppingCart className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p>
            <strong>El retiro descuenta stock al confirmar.</strong> Agregá solo los productos que salen físicamente del depósito.
          </p>
        </div>

        {confirmDiscard && (
          <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
            <span className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              Tenés {cart.length} producto{cart.length === 1 ? '' : 's'} en el carrito de retiro. ¿Querés salir sin confirmar?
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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <div className="space-y-3">
            <LogisticsProductPicker
              products={products}
              search={search}
              selected={selectedProd}
              quantity={qtyStr}
              mode="withdrawal"
              onSearch={setSearch}
              onSelect={setSelectedProd}
              onQuantity={setQtyStr}
              onAdd={handleAdd}
              onQuickAddOne={(p) => addProductWithQty(p, 1)}
            />

            <Input
              label="Destino / Observación (Opcional)"
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Ej: Reposición mostrador ferretería..."
            />
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 flex flex-wrap gap-1.5 justify-between border-b border-slate-100">
              <span>Carrito de retiro ({cart.length}/{MAX_ITEMS_PER_BOX})</span>
              <span className="tabular-nums text-rose-700">−{totalUnits} unidades</span>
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
                  const resultEst = disp - item.cantidad;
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
                            <strong className={resultEst < 0 ? 'text-rose-700' : 'text-slate-800'}>{resultEst}</strong>
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            aria-label={`Restar 1 al retiro de ${item.productoNombre}`}
                            disabled={item.cantidad <= 1}
                            onClick={() =>
                              setCart(cart.map((x) => (x.productoId === item.productoId ? { ...x, cantidad: Math.max(1, x.cantidad - 1) } : x)))
                            }
                            className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            aria-label={`Cantidad a retirar de ${item.productoNombre}`}
                            min={1}
                            max={disp}
                            value={item.cantidad}
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value, 10);
                              if (!isNaN(parsed) && parsed >= 1 && parsed <= disp) {
                                setCart(cart.map((x) => (x.productoId === item.productoId ? { ...x, cantidad: parsed } : x)));
                              }
                            }}
                            className="min-h-9 w-16 rounded-xl border border-rose-200 px-1.5 py-1 text-center font-mono font-bold text-rose-700"
                          />
                          <button
                            type="button"
                            aria-label={`Sumar 1 al retiro de ${item.productoNombre}`}
                            disabled={item.cantidad >= disp}
                            onClick={() =>
                              setCart(cart.map((x) => (x.productoId === item.productoId ? { ...x, cantidad: Math.min(disp, x.cantidad + 1) } : x)))
                            }
                            className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setCart(cart.filter((x) => x.productoId !== item.productoId))}
                            aria-label={`Quitar ${item.productoNombre}`}
                            className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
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

        {/* Resumen fijo inferior */}
        <div className="sticky bottom-0 bg-white pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="text-xs sm:text-sm font-semibold text-slate-700">
            <span>{cart.length} producto{cart.length === 1 ? '' : 's'}</span>
            {' · '}
            <strong className="text-rose-700 tabular-nums">−{totalUnits} unidades</strong>
            <span className="block text-[11px] font-normal text-slate-500">
              El stock definitivo se valida y descuenta en el servidor.
            </span>
          </div>
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:justify-end gap-2">
            <Button type="button" variant="secondary" onClick={requestClose} disabled={loading}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              onClick={handleConfirm}
              loading={loading}
              disabled={cart.length === 0}
              icon={<ShoppingCart className="w-4 h-4" />}
            >
              {totalUnits > 0 ? `Confirmar Retiro (−${totalUnits} u.)` : 'Confirmar Retiro Físico'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
