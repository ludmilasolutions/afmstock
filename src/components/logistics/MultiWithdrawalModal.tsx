import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Producto } from '@/types/product';
import { RetiroItem, MAX_ITEMS_PER_ATOMIC_OP } from '@/types/logistics';
import { SearchEngine } from '@/search/searchEngine';
import { generateOperationId } from '@/services/inventoryTransactionService';
import { useToast } from '@/context/ToastContext';
import { Search, Plus, Trash2, ShoppingCart } from 'lucide-react';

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

  const searchResults = useMemo(() => {
    if (!search.trim()) return [];
    return SearchEngine.performLocalSearch(products, search, { limit: 8 });
  }, [products, search]);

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
      if (cart.length >= MAX_ITEMS_PER_ATOMIC_OP) {
        showToast(`Máximo ${MAX_ITEMS_PER_ATOMIC_OP} productos por retiro`, 'warning');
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
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
          <div className="sm:col-span-7 relative">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
              Buscar Producto
            </label>
            <div className="relative">
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setSelectedProd(null);
                }}
                placeholder="Nombre, código o marca..."
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            </div>
            {search.trim() && !selectedProd && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-48 overflow-y-auto z-30 divide-y divide-slate-100">
                {searchResults.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setSelectedProd(p);
                      setSearch(`${p.nombre}${p.marca ? ` (${p.marca})` : ''}${p.codigo ? ` · ${p.codigo}` : ''}`);
                    }}
                    className="w-full text-left p-2.5 hover:bg-indigo-50/50 text-xs flex justify-between items-center gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{p.nombre}</p>
                      <p className="text-[11px] text-indigo-700 font-semibold">
                        {p.marca && p.marca.trim() ? p.marca : <span className="text-slate-400 font-normal">Sin marca</span>}
                        {p.codigo && <span className="text-slate-400 font-mono font-normal ml-1.5">· {p.codigo}</span>}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-slate-600 flex-shrink-0">Stock: {p.cantidad ?? 0}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="sm:col-span-3">
            <Input
              label="Cantidad"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              placeholder="Ej: 2"
              value={qtyStr}
              onChange={(e) => {
                const v = e.target.value;
                if (v === '' || /^\d+$/.test(v)) setQtyStr(v);
              }}
            />
          </div>

          <div className="sm:col-span-2">
            <Button type="button" onClick={handleAdd} className="w-full" icon={<Plus className="w-4 h-4" />}>
              Sumar
            </Button>
          </div>
        </div>

        <div className="border border-slate-200 rounded-2xl overflow-hidden">
          <div className="bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-600 flex justify-between">
            <span>Carrito de Retiro ({cart.length}/{MAX_ITEMS_PER_ATOMIC_OP})</span>
            <span className="font-mono">{cart.reduce((a, b) => a + b.cantidad, 0)} unidades</span>
          </div>
          {cart.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Agregá los artículos que vas a retirar del depósito.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {cart.map((item) => {
                const avail = prodMap.get(item.productoId)?.cantidad ?? 0;
                const remaining = avail - item.cantidad;
                return (
                  <div key={item.productoId} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 truncate">{item.productoNombre}</p>
                      <p className="text-[11px] font-mono text-slate-600">
                        Disponible: {avail} → Quedará: <strong className={remaining <= 0 ? 'text-rose-600' : 'text-emerald-700'}>{remaining}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="font-mono font-bold text-rose-700">−{item.cantidad}</span>
                      <button
                        type="button"
                        onClick={() => setCart(cart.filter((x) => x.productoId !== item.productoId))}
                        aria-label={`Quitar ${item.productoNombre}`}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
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

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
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
