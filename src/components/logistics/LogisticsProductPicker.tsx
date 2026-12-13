import React, { useId, useMemo, useRef } from 'react';
import { Plus, Search } from 'lucide-react';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { SearchEngine } from '@/search/searchEngine';
import type { Producto } from '@/types/product';

interface LogisticsProductPickerProps {
  products: Producto[];
  search: string;
  selected: Producto | null;
  quantity: string;
  onSearch: (text: string) => void;
  onSelect: (product: Producto | null) => void;
  onQuantity: (quantity: string) => void;
  onAdd: () => void;
}

export const LogisticsProductPicker: React.FC<LogisticsProductPickerProps> = ({
  products, search, selected, quantity, onSearch, onSelect, onQuantity, onAdd,
}) => {
  const id = useId();
  const quantityInput = useRef<HTMLInputElement>(null);
  const searching = Boolean(search.trim() && !selected);
  const results = useMemo(() => searching
    ? SearchEngine.performLocalSearch(products, search, { limit: 8 })
    : [], [products, search, searching]);

  return (
    <div className="grid grid-cols-2 items-end gap-2">
      <div className="col-span-2 min-w-0">
        <Input
          id={id}
          label="Buscar producto"
          type="search"
          autoComplete="off"
          value={search}
          onChange={(e) => { onSelect(null); onSearch(e.target.value); }}
          placeholder="Nombre, código o marca..."
          leftIcon={<Search className="w-4 h-4 text-indigo-600" />}
        />
        {searching && (
          <div className="mt-1 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-indigo-200 bg-white shadow-sm">
            {results.length === 0 && (
              <p role="status" className="p-3 text-sm text-slate-600">No encontramos ese producto.</p>
            )}
            {results.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  onSelect(p);
                  onSearch(`${p.nombre}${p.marca ? ` (${p.marca})` : ''}${p.codigo ? ` · ${p.codigo}` : ''}`);
                  quantityInput.current?.focus();
                }}
                className="flex w-full items-center justify-between gap-2 p-3 text-left text-sm hover:bg-indigo-50 focus-visible:bg-indigo-50"
              >
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <strong className="block text-slate-900">{p.nombre}</strong>
                  <span className="text-xs text-indigo-700">{p.marca?.trim() || 'Sin marca'} · {p.codigo || 'S/C'}</span>
                </span>
                <span className="shrink-0 rounded-lg bg-slate-100 p-1.5 text-xs font-semibold tabular-nums text-slate-700">
                  Stock: {p.cantidad ?? 0}
                </span>
              </button>
            ))}
          </div>
        )}
        {selected && (
          <p className="mt-1 text-xs text-indigo-800 [overflow-wrap:anywhere]" role="status">
            {selected.marca?.trim() || 'Sin marca'} · {selected.codigo || 'S/C'} · Stock: {selected.cantidad ?? 0}
          </p>
        )}
      </div>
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
      />
      <Button type="button" onClick={onAdd} icon={<Plus className="w-4 h-4" />}>
        Agregar
      </Button>
    </div>
  );
};
