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
  onSearch: (text: string) => void;
  onSelect: (product: Producto | null) => void;
  onQuantity: (quantity: string) => void;
  onAdd: () => void;
  onQuickAddOne?: (product: Producto) => void;
}

export const LogisticsProductPicker: React.FC<LogisticsProductPickerProps> = ({
  products,
  search,
  selected,
  quantity,
  mode = 'box',
  onSearch,
  onSelect,
  onQuantity,
  onAdd,
  onQuickAddOne,
}) => {
  const id = useId();
  const searchInput = useRef<HTMLInputElement>(null);
  const quantityInput = useRef<HTMLInputElement>(null);
  const searching = Boolean(search.trim() && !selected);
  const results = useMemo(
    () => (searching ? SearchEngine.performLocalSearch(products, search, { limit: 10 }) : []),
    [products, search, searching]
  );

  const parsedQty = parseInt(quantity, 10);
  const estimatedAfterWithdrawal =
    mode === 'withdrawal' && selected && !Number.isNaN(parsedQty) && parsedQty > 0
      ? (selected.cantidad ?? 0) - parsedQty
      : null;
  const estimatedAfterIncome =
    mode === 'income' && selected && !Number.isNaN(parsedQty) && parsedQty > 0
      ? (selected.cantidad ?? 0) + parsedQty
      : null;

  const triggerAddAndRefocus = () => {
    onAdd();
    window.setTimeout(() => {
      searchInput.current?.focus();
    }, 30);
  };

  return (
    <div className="space-y-3">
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
              quantityInput.current?.focus();
            }
          }}
          placeholder="Nombre, marca o código de producto..."
          leftIcon={<Search className="w-4 h-4 text-indigo-600" />}
        />

        {searching && (
          <div
            role="listbox"
            aria-label="Resultados de productos"
            className="mt-1.5 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-2xl border border-indigo-200 bg-white shadow-sm"
          >
            {results.length === 0 && (
              <p role="status" className="p-3.5 text-sm text-slate-600">
                No encontramos ese producto. Probá combinando nombre y marca.
              </p>
            )}
            {results.map((p) => {
              const noStock = (p.cantidad ?? 0) <= 0;
              const disabledForWithdrawal = mode === 'withdrawal' && noStock;
              return (
                <div
                  key={p.id}
                  className={`p-2.5 transition-colors ${
                    disabledForWithdrawal ? 'bg-slate-50/70 opacity-65' : 'hover:bg-indigo-50/70'
                  }`}
                >
                  <button
                    type="button"
                    disabled={disabledForWithdrawal}
                    onClick={() => {
                      onSelect(p);
                      onSearch(p.nombre);
                      quantityInput.current?.focus();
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
                        quantityInput.current?.focus();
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
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums ${
                          noStock
                            ? mode === 'withdrawal'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-slate-100 text-slate-600'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200/70'
                        }`}
                      >
                        Stock: {p.cantidad ?? 0}
                      </span>
                      {onQuickAddOne && !disabledForWithdrawal && (
                        <button
                          type="button"
                          onClick={() => {
                            onQuickAddOne(p);
                            searchInput.current?.focus();
                          }}
                          title={`Sumar 1 unidad de ${p.nombre}`}
                          aria-label={`Sumar 1 de ${p.nombre}`}
                          className="min-h-8 min-w-9 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                        >
                          +1
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {selected && (
          <div className="mt-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs text-indigo-950 space-y-1" role="status">
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold text-sm text-slate-900 leading-snug break-words min-w-0">
                {selected.nombre}
              </p>
              <button
                type="button"
                aria-label="Cambiar producto seleccionado"
                onClick={() => {
                  onSelect(null);
                  onSearch('');
                  searchInput.current?.focus();
                }}
                className="shrink-0 p-1 rounded-lg text-indigo-700 hover:bg-indigo-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="break-words">
                <strong>{selected.marca?.trim() ? formatBrandLabel(selected.marca) : 'Sin marca'}</strong> ·{' '}
                <span className="font-mono">{selected.codigo || 'Sin código'}</span>
                {selected.ubicacion ? ` · ${selected.ubicacion}` : ''}
              </span>
              <span className="font-semibold tabular-nums shrink-0">
                Disponible: <strong>{selected.cantidad ?? 0}</strong>
                {estimatedAfterWithdrawal !== null && (
                  <span className={estimatedAfterWithdrawal < 0 ? 'text-rose-700 ml-1.5' : 'text-emerald-800 ml-1.5'}>
                    → Estimado: {estimatedAfterWithdrawal}
                  </span>
                )}
                {estimatedAfterIncome !== null && (
                  <span className="text-emerald-800 ml-1.5">
                    → Estimado: {estimatedAfterIncome}
                  </span>
                )}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-[1fr_auto] items-end gap-2">
        <Input
          id={`${id}-qty`}
          ref={quantityInput}
          label="Cantidad"
          type="number"
          inputMode="numeric"
          min="1"
          step="1"
          placeholder="Ej: 2"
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
  );
};
