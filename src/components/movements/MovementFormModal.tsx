import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Producto } from '@/types/product';
import { SearchEngine } from '@/search/searchEngine';
import { generateOperationId } from '@/services/inventoryTransactionService';
import { useToast } from '@/context/ToastContext';
import { ArrowDownCircle, ArrowUpCircle, Search } from 'lucide-react';

interface MovementFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Producto[];
  defaultType?: 'entrada' | 'salida';
  physicalEntryConfirmed?: boolean;
  onPrepareBox?: () => void;
  preselectedProduct?: Producto | null;
  onSubmit: (data: { productoId: string; tipo: 'entrada' | 'salida'; cantidad: number; nota?: string; operationId?: string }) => Promise<void>;
}

export const MovementFormModal: React.FC<MovementFormModalProps> = ({
  isOpen,
  onClose,
  products,
  defaultType = 'entrada',
  preselectedProduct = null,
  physicalEntryConfirmed = false,
  onPrepareBox,
  onSubmit,
}) => {
  const { showToast } = useToast();
  const [tipo, setTipo] = useState<'entrada' | 'salida'>(defaultType);
  const [selectedProduct, setSelectedProduct] = useState<Producto | null>(preselectedProduct);
  const [searchProd, setSearchProd] = useState('');
  const [cantidad, setCantidad] = useState<string>('');
  const [nota, setNota] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [pendingEntry, setPendingEntry] = useState<{ product: Producto; units: number } | null>(null);
  const submitting = React.useRef(false);
  const [loading, setLoading] = useState(false);
  const [operationId, setOperationId] = useState<string>(() => generateOperationId('mov'));

  useEffect(() => {
    setPendingEntry(null);
    setTipo(defaultType);
    if (preselectedProduct) {
      setSelectedProduct(preselectedProduct);
      setSearchProd(`${preselectedProduct.codigo ? preselectedProduct.codigo + ' - ' : ''}${preselectedProduct.nombre}`);
    } else {
      setSelectedProduct(null);
      setSearchProd('');
    }
    setCantidad('');
    setNota('');
    setIsDropdownOpen(false);
    setOperationId(generateOperationId('mov'));
  }, [defaultType, preselectedProduct, isOpen]);

  const searchResults = useMemo(() => {
    if (!searchProd.trim()) return products.slice(0, 20);
    return SearchEngine.performLocalSearch(products, searchProd, { limit: 20 });
  }, [products, searchProd]);

  const handleSelectProduct = (p: Producto) => {
    setSelectedProduct(p);
    setSearchProd(`${p.codigo ? p.codigo + ' - ' : ''}${p.nombre}`);
    setIsDropdownOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current || pendingEntry) return;

    if (!selectedProduct) {
      showToast('Seleccioná un producto de la lista', 'warning');
      return;
    }

    const parsedCantidad = parseInt(cantidad, 10);
    if (!cantidad.trim() || isNaN(parsedCantidad) || parsedCantidad <= 0) {
      showToast('Ingresá una cantidad válida mayor a 0', 'warning');
      return;
    }

    if (tipo === 'salida' && (selectedProduct.cantidad || 0) < parsedCantidad) {
      showToast(
        `Stock insuficiente de ${selectedProduct.nombre}. Disponible: ${selectedProduct.cantidad || 0}`,
        'error'
      );
      return;
    }

    if (tipo === 'entrada' && !physicalEntryConfirmed) {
      setPendingEntry({ product: selectedProduct, units: parsedCantidad });
      return;
    }
    await saveMovement(selectedProduct, parsedCantidad);
  };

  const saveMovement = async (product: Producto, units: number) => {
    if (submitting.current) return;
    submitting.current = true;
    try {
      setLoading(true);
      await onSubmit({
        productoId: product.id,
        tipo,
        cantidad: units,
        nota: nota.trim() || undefined,
        operationId,
      });
      showToast(
        `${tipo === 'entrada' ? 'Entrada' : 'Salida'} de ${units} u. registrada para ${product.nombre}`,
        'success'
      );
      onClose();
    } catch (err: any) {
      showToast(err.message || 'Error al registrar el movimiento', 'error');
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const close = () => {
    if (!submitting.current) onClose();
  };

  if (pendingEntry) {
    return (
      <Modal isOpen={isOpen} onClose={close} title="Antes de sumar stock" maxWidth="sm">
        <div className="space-y-4">
          <div className="rounded-2xl border border-orange-200 bg-orange-50 p-3 [overflow-wrap:anywhere]">
            <p className="text-sm font-bold text-slate-900">{pendingEntry.product.nombre}</p>
            <p className="text-sm text-orange-900">Se sumarán {pendingEntry.units} unidades al stock.</p>
          </div>
          <p className="text-base font-semibold text-slate-900">¿La mercadería ya se encuentra físicamente en el depósito?</p>
          <p className="text-sm text-slate-600">Si llegó en una caja registrada, usá Recibir mercadería para evitar duplicar el ingreso.</p>
          <div className="grid gap-2">
            <Button loading={loading} onClick={() => saveMovement(pendingEntry.product, pendingEntry.units)}>
              Sí, registrar ingreso
            </Button>
            {onPrepareBox && (
              <Button variant="outline" disabled={loading} onClick={() => { close(); onPrepareBox(); }}>
                No, preparar caja
              </Button>
            )}
            <Button variant="secondary" disabled={loading} onClick={() => setPendingEntry(null)}>
              Volver a editar
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={close}
      title={tipo === 'entrada' ? 'Registrar Entrada de Stock' : 'Registrar Salida de Stock'}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 [overflow-wrap:anywhere]">
        {/* Selector de Tipo (Entrada / Salida) */}
        <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-2xl">
          <button
            type="button"
            aria-pressed={tipo === 'entrada'}
            disabled={loading}
            onClick={() => setTipo('entrada')}
            className={`flex items-center justify-center min-h-11 px-1 gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              tipo === 'entrada'
                ? 'bg-orange-700 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowDownCircle className="w-4 h-4" />
            Entrada (Sumar)
          </button>
          <button
            type="button"
            aria-pressed={tipo === 'salida'}
            disabled={loading}
            onClick={() => setTipo('salida')}
            className={`flex items-center justify-center min-h-11 px-1 gap-1.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              tipo === 'salida'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowUpCircle className="w-4 h-4" />
            Salida (Restar)
          </button>
        </div>

        <p className={`rounded-xl border px-3 py-2.5 text-sm ${tipo === 'entrada'
          ? 'border-orange-200 bg-orange-50 text-orange-900'
          : 'border-rose-200 bg-rose-50 text-rose-900'}`}>
          {tipo === 'entrada'
            ? 'Suma stock al confirmar. Usá esta opción solo si la mercadería ya llegó sin una caja registrada.'
            : 'Resta stock al confirmar. Registrá la cantidad que sale del depósito.'}
        </p>

        {/* Buscador de producto con autocomplete */}
        <div className="relative" onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setIsDropdownOpen(false);
        }}>
          <label htmlFor="movement-product" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Producto *
          </label>
          <div className="relative">
            <input
              id="movement-product"
              type="text"
              autoComplete="off"
              required
              placeholder="Nombre, marca o código"
              value={searchProd}
              onChange={(e) => {
                setSearchProd(e.target.value);
                setSelectedProduct(null);
                setIsDropdownOpen(true);
              }}
              onFocus={() => setIsDropdownOpen(true)}
              className="w-full rounded-xl border border-slate-200 hover:border-slate-300 bg-white pl-9 pr-2 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 shadow-xs"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
          </div>

          {/* Menú desplegable */}
          {isDropdownOpen && (
            <div className="relative mt-1 bg-white rounded-2xl border border-slate-200 shadow-xl max-h-56 overflow-y-auto z-20 divide-y divide-slate-100">
              {searchResults.length === 0 ? (
                <div className="p-3 text-xs text-slate-500 text-center font-medium">
                  No se encontraron productos coincidentes
                </div>
              ) : (
                searchResults.map((p) => {
                  const status = SearchEngine.getStockStatus(p.cantidad, p.stockMinimo);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => handleSelectProduct(p)}
                      className="w-full text-left min-h-12 p-2.5 hover:bg-indigo-50 cursor-pointer flex items-center justify-between text-xs transition-colors"
                    >
                      <span className="flex flex-col pr-2 min-w-0">
                        <span className="font-semibold text-sm text-slate-900">{p.nombre}</span>
                        <span className="text-[11px] font-semibold text-indigo-700">
                          {p.marca && p.marca.trim() ? p.marca : <span className="text-slate-400 font-normal">Sin marca</span>}
                          <span className="font-mono text-slate-400 font-normal ml-1.5">· {p.codigo || 'S/C'}</span>
                        </span>
                      </span>
                      <span className={`font-mono shrink-0 font-bold ${status.colorClass}`}>
                        Stock: {p.cantidad ?? 0}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Indicador de producto seleccionado y stock resultante estimado */}
        {selectedProduct && (() => {
          const currentStock = selectedProduct.cantidad ?? 0;
          const qtyNum = parseInt(cantidad, 10);
          const hasValidQty = Boolean(cantidad.trim() && !isNaN(qtyNum) && qtyNum > 0);
          const estimatedStock = hasValidQty
            ? tipo === 'entrada'
              ? currentStock + qtyNum
              : currentStock - qtyNum
            : null;
          return (
            <div className="bg-indigo-50/90 p-3.5 rounded-2xl border border-indigo-200/80 space-y-2 text-xs">
              <div className="flex flex-wrap gap-2 items-start justify-between">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <strong className="block text-sm text-slate-900">{selectedProduct.nombre}</strong>
                  <span className="text-slate-600 font-medium block mt-0.5">
                    {selectedProduct.marca?.trim() ? `Marca: ${selectedProduct.marca}` : 'Sin marca'}
                    {selectedProduct.codigo ? ` · ${selectedProduct.codigo}` : ''}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[11px] text-slate-500 block">Stock actual</span>
                  <strong className="text-base font-mono text-slate-900">{currentStock} u.</strong>
                </div>
              </div>

              {estimatedStock !== null && (
                <div className={`rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 border ${
                  estimatedStock < 0
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : tipo === 'entrada'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
                }`}>
                  <span className="font-semibold">
                    {tipo === 'entrada' ? `Ingreso: +${qtyNum} u.` : `Retiro: −${qtyNum} u.`}
                  </span>
                  <span className="font-mono font-bold">
                    Stock resultante estimado: {estimatedStock} u.
                  </span>
                </div>
              )}

              <p className="text-[11px] text-slate-500">
                El stock definitivo será confirmado por el servidor al guardar la operación.
              </p>

              {tipo === 'salida' && currentStock <= 0 && (
                <span className="text-rose-700 font-bold block">Sin existencias disponibles para despachar</span>
              )}
            </div>
          );
        })()}

        {/* Cantidad y Nota */}
        <div className="grid grid-cols-1 sm:grid-cols-[7rem_1fr] items-end gap-3">
          <div>
            <Input
              label="Cantidad *"
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              required
              placeholder="Ej: 1"
              value={cantidad}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '' || /^\d+$/.test(val)) {
                  setCantidad(val);
                }
              }}
            />
          </div>

          <div>
            <Input
              label="Motivo o nota (opcional)"
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              placeholder="Ej. Remito 0123"
            />
          </div>
        </div>

        {/* Botones */}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button
            type="submit"
            variant={tipo === 'entrada' ? 'primary' : 'danger'}
            loading={loading}
          >
            {tipo === 'entrada' ? 'Registrar Entrada' : 'Registrar Salida'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
