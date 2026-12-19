import React, { useId, useMemo, useRef } from 'react';
import { Plus, Search, MapPin, X } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { SearchEngine } from '@/search/searchEngine';
import { formatBrandLabel } from '@/utils/brand';
import type { Producto } from '@/types/product';

interface LogisticsProductPickerProps {
  products: Producto[];
  search: string;
  selected: Producto | null;
  quantity: string;
  mode?: 'box' | 'withdrawal' | 'income';
  cartQuantities?: Record<string, number>;
  onSearch: (text: string) => void;
  onSelect: (product: Producto | null) => void;
  onQuantity: (quantity: string) => void;
  onAdd: () => void;
  onQuickAddOne?: (product: Producto) => void;
  onQuickAdd?: (product: Producto, qty: number) => void;
}

const QUICK_AMOUNTS = [1, 5, 10] as const;

export const LogisticsProductPicker: React.FC<LogisticsProductPickerProps> = ({
  products,
  search,
  selected,
  quantity,
  mode = 'box',
  cartQuantities = {},
  onSearch,
  onSelect,
  onQuantity,
  onAdd,
  onQuickAddOne,
  onQuickAdd,
}) => {
  const id = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const quantityInput = useRef<HTMLInputElement>(null);
  const searching = Boolean(search.trim() && !selected);
  const results = useMemo(
    () => (searching ? SearchEngine.performLocalSearch(products, search, { limit: 12 }) : []),
    [products, search, searching]
  );

  const parsedQty = parseInt(quantity, 10);
  const selectedInCart = selected ? cartQuantities[selected.id] || 0 : 0;
  const estimatedAfterWithdrawal =
    mode === 'withdrawal' && selected && !Number.isNaN(parsedQty) && parsedQty > 0
      ? (selected.cantidad ?? 0) - (selectedInCart + parsedQty)
      : null;
  const estimatedAfterIncome =
    mode === 'income' && selected && !Number.isNaN(parsedQty) && parsedQty > 0
      ? (selected.cantidad ?? 0) + (selectedInCart + parsedQty)
      : null;

  const triggerAddAndRefocus = () => {
    onAdd();
    window.setTimeout(() => {
      searchInput.current?.focus();
    }, 30);
  };

  const handleQuickAddAmount = (p: Producto, amount: number) => {
    if (onQuickAdd) {
      onQuickAdd(p, amount);
    } else if (amount === 1 && onQuickAddOne) {
      onQuickAddOne(p);
    }
    window.setTimeout(() => {
      searchInput.current?.focus();
    }, 20);
  };

  const hasQuickAdd = Boolean(onQuickAdd || onQuickAddOne);
  const chipStyle =
    mode === 'withdrawal'
      ? 'border border-rose-200 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white'
      : mode === 'income'
      ? 'border border-emerald-200 bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white'
      : 'border border-indigo-200 bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white';

  const primaryChipStyle =
    mode === 'withdrawal'
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : mode === 'income'
      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
      : 'bg-indigo-600 hover:bg-indigo-700 text-white';

  return (
    <div className="space-y-2.5">
      <div className="min-w-0">
        <Input
          id={id}
          ref={searchInput}
          label="Buscar producto"
          type="search"
          autoComplete="off"
          value={search}
          onChange={(e) => {
            onSelect(null);
            onSearch(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && searching && results.length > 0) {
              e.preventDefault();
              const first = results[0];
              if (mode === 'withdrawal' && (first.cantidad ?? 0) <= 0) return;
              onSelect(first);
              onSearch(first.nombre);
              window.setTimeout(() => quantityInput.current?.focus(), 20);
            }
          }}
          placeholder="Nombre, marca o código de producto..."
          leftIcon={<Search className="w-4 h-4 text-indigo-600" />}
        />

        {searching && (
          <div
            role="listbox"
            aria-label="Resultados de productos"
            className="mt-1.5 max-h-80 lg:max-h-[46dvh] divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-indigo-200 bg-white shadow-sm"
          >
            {results.length === 0 && (
              <p role="status" className="p-3.5 text-sm text-slate-600">
                No encontramos ese producto. Probá combinando nombre y marca.
              </p>
            )}
            {results.map((p) => {
              const stockDisp = p.cantidad ?? 0;
              const noStock = stockDisp <= 0;
              const inCart = cartQuantities[p.id] || 0;
              const remainingForWithdrawal = stockDisp - inCart;
              const disabledForWithdrawal = mode === 'withdrawal' && noStock;

              return (
                <div
                  key={p.id}
                  className={`px-3 py-2 transition-colors ${
                    disabledForWithdrawal
                      ? 'bg-slate-50/70 opacity-65'
                      : inCart > 0
                      ? mode === 'withdrawal'
                        ? 'bg-rose-50/35 hover:bg-rose-50/70'
                        : mode === 'income'
                        ? 'bg-emerald-50/35 hover:bg-emerald-50/70'
                        : 'bg-indigo-50/35 hover:bg-indigo-50/70'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabledForWithdrawal}
                    onClick={() => {
                      onSelect(p);
                      onSearch(p.nombre);
                      window.setTimeout(() => quantityInput.current?.focus(), 20);
                    }}
                    className="w-full text-left text-sm cursor-pointer disabled:cursor-not-allowed"
                  >
                    <strong className="block text-slate-900 leading-snug break-words">
                      {SearchEngine.highlightReact(p.nombre, search)}
                    </strong>
                  </button>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={disabledForWithdrawal}
                      onClick={() => {
                        onSelect(p);
                        onSearch(p.nombre);
                        window.setTimeout(() => quantityInput.current?.focus(), 20);
                      }}
                      className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-left cursor-pointer disabled:cursor-not-allowed min-w-0"
                    >
                      <span className="font-semibold text-indigo-700">
                        {p.marca?.trim() ? SearchEngine.highlightReact(formatBrandLabel(p.marca), search) : 'Sin marca'}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-600">{p.codigo || 'Sin código'}</span>
                      {(p.ubicacion || p.categoria) && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="inline-flex items-center gap-0.5 text-slate-500">
                            {p.ubicacion && <MapPin className="w-3 h-3" />}
                            {p.ubicacion || p.categoria}
                          </span>
                        </>
                      )}
                      {inCart > 0 && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                            mode === 'withdrawal'
                              ? 'bg-rose-100 text-rose-800'
                              : mode === 'income'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-indigo-100 text-indigo-800'
                          }`}
                        >
                          En lista: {inCart}
                        </span>
                      )}
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {/* En Preparar caja NO mostramos el stock del depósito para evitar confusión */}
                      {mode !== 'box' && (
                        <span
                          className={`rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums ${
                            noStock
                              ? mode === 'withdrawal'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                : 'bg-slate-100 text-slate-600'
                              : 'bg-emerald-50 text-emerald-800 border border-emerald-200/70'
                          }`}
                        >
                          {mode === 'withdrawal' && noStock ? 'Sin stock' : `Stock: ${stockDisp}`}
                        </span>
                      )}

                      {hasQuickAdd && !disabledForWithdrawal && (
                        <div className="flex items-center gap-1">
                          {(onQuickAdd ? QUICK_AMOUNTS : ([1] as const)).map((amt) => {
                            const exceedsForWithdrawal = mode === 'withdrawal' && amt > remainingForWithdrawal;
                            return (
                              <button
                                key={amt}
                                type="button"
                                disabled={exceedsForWithdrawal}
                                onClick={() => handleQuickAddAmount(p, amt)}
                                title={
                                  exceedsForWithdrawal
                                    ? `Solo quedan ${Math.max(0, remainingForWithdrawal)} u. disponibles`
                                    : `Sumar ${amt} unidad${amt === 1 ? '' : 'es'} de ${p.nombre}`
                                }
                                aria-label={`Sumar ${amt} de ${p.nombre}`}
                                className={`min-h-8 min-w-8 px-2 rounded-xl text-xs font-bold tabular-nums transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                                  amt === 1 ? primaryChipStyle : chipStyle
                                }`}
                              >
                                +{amt}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* El campo de cantidad personalizada aparece únicamente cuando hay un producto seleccionado */}
        {selected && (
          <div className="mt-2 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2.5" role="status">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-sm text-slate-900 leading-snug break-words">
                  {selected.nombre}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-indigo-950">
                  <strong>{selected.marca?.trim() ? formatBrandLabel(selected.marca) : 'Sin marca'}</strong>
                  <span>·</span>
                  <span className="font-mono">{selected.codigo || 'Sin código'}</span>
                  {selected.ubicacion ? ` · ${selected.ubicacion}` : ''}
                  {selectedInCart > 0 && (
                    <span className="rounded-full bg-indigo-100 text-indigo-800 px-2 py-0.5 text-[11px] font-bold">
                      En lista: {selectedInCart}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                aria-label="Cambiar producto seleccionado"
                onClick={() => {
                  onSelect(null);
                  onSearch('');
                  onQuantity('');
                  searchInput.current?.focus();
                }}
                className="shrink-0 p-1 rounded-lg text-indigo-700 hover:bg-indigo-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {mode !== 'box' && (
              <div className="text-xs font-semibold tabular-nums text-slate-700">
                Disponible: <strong>{selected.cantidad ?? 0}</strong>
                {estimatedAfterWithdrawal !== null && (
                  <span className={estimatedAfterWithdrawal < 0 ? 'text-rose-700 ml-1.5' : 'text-emerald-800 ml-1.5'}>
                    → Quedan: {estimatedAfterWithdrawal}
                  </span>
                )}
                {estimatedAfterIncome !== null && (
                  <span className="text-emerald-800 ml-1.5">
                    → Estimado: {estimatedAfterIncome}
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-[1fr_auto] items-end gap-2">
              <Input
                id={`${id}-qty`}
                ref={quantityInput}
                label="Cantidad personalizada"
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                placeholder="Ej: 12"
                value={quantity}
                onChange={(e) => {
                  const value = e.target.value;
                  if (/^\d*$/.test(value)) onQuantity(value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    triggerAddAndRefocus();
                  }
                }}
              />
              <Button type="button" onClick={triggerAddAndRefocus} icon={<Plus className="w-4 h-4" />}>
                Agregar
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
