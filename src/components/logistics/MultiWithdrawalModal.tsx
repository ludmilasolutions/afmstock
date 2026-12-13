import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Producto } from '@/types/product';
import { RetiroItem, MAX_ITEMS_PER_BOX } from '@/types/logistics';
import { LogisticsProductPicker } from './LogisticsProductPicker';
import { generateOperationId } from '@/services/inventoryTransactionService';
import { useToast } from '@/context/ToastContext';
import { Trash2, ShoppingCart } from 'lucide-react';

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
  const [operationId, setOperationId] = useState(() => generateOperationId('ret'));

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setSelectedProd(null);
      setQtyStr('');
      setCart([]);
      setObservaciones('');
      setOperationId(generateOperationId('ret'));
    }
  }, [isOpen]);

  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const handleAdd = () => {
    if (!selectedProd) {
      showToast('Seleccioná un producto', 'warning');
      return;
    }
    const qty = parseInt(qtyStr, 10);
    if (!qtyStr.trim() || isNaN(qty) || qty <= 0) {
      showToast('Ingresá una cantidad mayor a 0', 'warning');
      return;
    }
    const available = selectedProd.cantidad ?? 0;
    const existing = cart.find((c) => c.productoId === selectedProd.id);
    const totalRequested = (existing?.cantidad || 0) + qty;
    if (totalRequested > available) {
      showToast(`Stock insuficiente de "${selectedProd.nombre}". Disponible: ${available}`, 'error');
      return;
    }
    if (existing) {
      setCart(cart.map((c) => (c.productoId === selectedProd.id ? { ...c, cantidad: totalRequested } : c)));
    } else {
      if (cart.length >= MAX_ITEMS_PER_BOX) {
        showToast(`Máximo ${MAX_ITEMS_PER_BOX} productos por retiro`, 'warning');
        return;
      }
      setCart([
        ...cart,
        {
          productoId: selectedProd.id,
          productoNombre: selectedProd.nombre,
          productoCodigo: selectedProd.codigo || '',
          ...(selectedProd.marca ? { productoMarca: selectedProd.marca } : {}),
          cantidad: qty,
        },
      ]);
    }
    setSelectedProd(null);
    setSearch('');
    setQtyStr('');
  };

  const handleConfirm = async () => {
    if (cart.length === 0) {
      showToast('Agregá al menos un producto al retiro', 'warning');
      return;
    }
    try {
      setLoading(true);
      const res = await onConfirmWithdrawal({ items: cart, observaciones, operationId });
      showToast(`Retiro ${res.codigo} confirmado y descontado del depósito`, 'success');
      onClose();
    } catch (err: any) {
      showToast(err.message || 'No se pudo confirmar el retiro', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Retiro Múltiple del Depósito" maxWidth="lg">
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 text-rose-950 p-3 text-sm">
          <ShoppingCart className="h-5 w-5 shrink-0" aria-hidden="true" />
          <p>
            <strong>El retiro descuenta stock al confirmar.</strong> Agregá solo los productos que salen del depósito.
          </p>
        </div>

        <LogisticsProductPicker
          products={products}
          search={search}
          selected={selectedProd}
          quantity={qtyStr}
          onSearch={setSearch}
          onSelect={setSelectedProd}
          onQuantity={setQtyStr}
          onAdd={handleAdd}
        />

        <div className="overflow-hidden rounded-2xl border border-slate-200">
          <div className="bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 flex flex-wrap gap-1.5 justify-between">
            <span>Productos a retirar ({cart.length}/{MAX_ITEMS_PER_BOX})</span>
            <span className="font-mono">{cart.reduce((a, b) => a + b.cantidad, 0)} unidades</span>
          </div>
          {cart.length === 0 ? (
            <div className="px-3 py-5 text-center text-sm text-slate-600">
              Agregá los artículos que vas a retirar del depósito.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {cart.map((item) => {
                const avail = prodMap.get(item.productoId)?.cantidad ?? 0;
                const remaining = avail - item.cantidad;
                return (
                  <div key={item.productoId} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div className="min-w-0 flex-1 basis-32 [overflow-wrap:anywhere]">
                      <p className="font-bold text-slate-900">{item.productoNombre}</p>
                      <p className="text-xs tabular-nums text-slate-600">
                        Disponible: {avail} → Quedará: <strong className={remaining <= 0 ? 'text-rose-600' : 'text-emerald-700'}>{remaining}</strong>
                      </p>
                    </div>
                    <div className="ml-auto flex items-center gap-2 flex-shrink-0">
                      <span className="font-mono font-bold text-rose-700">−{item.cantidad}</span>
                      <button
                        type="button"
                        onClick={() => setCart(cart.filter((x) => x.productoId !== item.productoId))}
                        aria-label={`Quitar ${item.productoNombre}`}
                        className="grid h-11 w-11 place-items-center rounded-xl text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <Input
          label="Destino / Observación (Opcional)"
          value={observaciones}
          onChange={(e) => setObservaciones(e.target.value)}
          placeholder="Ej: Reposición mostrador ferretería..."
        />

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleConfirm}
            loading={loading}
            icon={<ShoppingCart className="w-4 h-4" />}
          >
            Confirmar Retiro Físico
          </Button>
        </div>
      </div>
    </Modal>
  );
};
