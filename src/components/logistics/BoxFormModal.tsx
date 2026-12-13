import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Producto } from '@/types/product';
import { CajaLogistica, BoxItem, MAX_ITEMS_PER_ATOMIC_OP } from '@/types/logistics';
import { SearchEngine } from '@/search/searchEngine';
import { useToast } from '@/context/ToastContext';
import { Search, Plus, Trash2, PackagePlus } from 'lucide-react';

interface BoxFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Producto[];
  boxToEdit?: CajaLogistica | null;
  onCreateBox: (params: { items: Omit<BoxItem, 'cantidadRecibida'>[]; observaciones?: string; asDraft?: boolean }) => Promise<{ id: string; codigo: string }>;
  onUpdateBox: (params: { boxId: string; items: BoxItem[]; observaciones?: string; motivo?: string }) => Promise<void>;
}

export const BoxFormModal: React.FC<BoxFormModalProps> = ({
  isOpen,
  onClose,
  products,
  boxToEdit,
  onCreateBox,
  onUpdateBox,
}) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [qtyStr, setQtyStr] = useState('');
  const [selectedProd, setSelectedProd] = useState<Producto | null>(null);
  const [items, setItems] = useState<BoxItem[]>([]);
  const [observaciones, setObservaciones] = useState('');
  const [motivo, setMotivo] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (boxToEdit && isOpen) {
      setItems(boxToEdit.items.map((i) => ({ ...i })));
      setObservaciones(boxToEdit.observaciones || '');
      setMotivo('');
    } else if (isOpen) {
      setItems([]);
      setObservaciones('');
      setMotivo('');
    }
    setSearch('');
    setQtyStr('');
    setSelectedProd(null);
  }, [boxToEdit, isOpen]);

  const searchResults = useMemo(() => {
    if (!search.trim()) return [];
    return SearchEngine.performLocalSearch(products, search, { limit: 8 });
  }, [products, search]);

  const handleAddItem = () => {
    if (!selectedProd) {
      showToast('Seleccioná un producto de la lista', 'warning');
      return;
    }
    const qty = parseInt(qtyStr, 10);
    if (!qtyStr.trim() || isNaN(qty) || qty <= 0) {
      showToast('Ingresá una cantidad mayor a 0', 'warning');
      return;
    }

    const existingIdx = items.findIndex((i) => i.productoId === selectedProd.id);
    if (existingIdx >= 0) {
      const updated = [...items];
      updated[existingIdx] = {
        ...updated[existingIdx],
        cantidadEsperada: updated[existingIdx].cantidadEsperada + qty,
      };
      setItems(updated);
    } else {
      if (items.length >= MAX_ITEMS_PER_ATOMIC_OP) {
        showToast(`Máximo ${MAX_ITEMS_PER_ATOMIC_OP} productos por caja`, 'warning');
        return;
      }
      setItems([
        ...items,
        {
          productoId: selectedProd.id,
          productoNombre: selectedProd.nombre,
          productoCodigo: selectedProd.codigo || '',
          ...(selectedProd.marca ? { productoMarca: selectedProd.marca } : {}),
          cantidadEsperada: qty,
          cantidadRecibida: 0,
        },
      ]);
    }
    setSelectedProd(null);
    setSearch('');
    setQtyStr('');
  };

  const handleSave = async (asDraft = false) => {
    if (items.length === 0) {
      showToast('Agregá al menos un producto a la caja', 'warning');
      return;
    }
    try {
      setLoading(true);
      if (boxToEdit) {
        await onUpdateBox({ boxId: boxToEdit.id, items, observaciones, motivo });
        showToast(`Caja ${boxToEdit.codigo} actualizada (sin modificar stock)`, 'success');
      } else {
        const res = await onCreateBox({
          items: items.map(({ cantidadRecibida: _r, ...rest }) => rest),
          observaciones,
          asDraft,
        });
        showToast(`Caja ${res.codigo} creada (pendiente de ingreso a depósito)`, 'success');
      }
      onClose();
    } catch (err: any) {
      showToast(err.message || 'Error al guardar la caja', 'error');
    } finally {
      setLoading(false);
    }
  };

  const totalUnits = items.reduce((acc, i) => acc + i.cantidadEsperada, 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={boxToEdit ? `Editar Caja ${boxToEdit.codigo}` : 'Preparar Nueva Caja'}
      maxWidth="lg"
    >
      <div className="flex flex-col gap-4">
        <p className="text-xs text-slate-600 bg-indigo-50/70 border border-indigo-100 rounded-xl p-2.5">
          Preparar o editar una caja <strong>no modifica el stock del depósito</strong>. Las existencias solo suben cuando se confirma su recepción física.
        </p>

        {/* Buscador y agregado de ítem */}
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
                        <span className="text-slate-400 font-normal ml-1.5">· Stock: {p.cantidad ?? 0}</span>
                      </p>
                    </div>
                    <span className="font-mono text-slate-500 flex-shrink-0">{p.codigo || 'S/C'}</span>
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
              placeholder="Ej: 10"
              value={qtyStr}
              onChange={(e) => {
                const v = e.target.value;
                if (v === '' || /^\d+$/.test(v)) setQtyStr(v);
              }}
            />
          </div>

          <div className="sm:col-span-2">
            <Button type="button" onClick={handleAddItem} className="w-full" icon={<Plus className="w-4 h-4" />}>
              Agregar
            </Button>
          </div>
        </div>

        {/* Lista de ítems en la caja */}
        <div className="border border-slate-200 rounded-2xl overflow-hidden">
          <div className="bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-600 flex justify-between">
            <span>Contenido ({items.length}/{MAX_ITEMS_PER_ATOMIC_OP} artículos)</span>
            <span className="font-mono">{totalUnits} unidades</span>
          </div>
          {items.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              Todavía no agregaste productos a esta caja.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {items.map((it, idx) => (
                <div key={it.productoId} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{it.productoNombre}</p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {it.productoCodigo || 'S/C'}
                      {it.cantidadRecibida > 0 && ` · Ya recibidas: ${it.cantidadRecibida}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <input
                      type="number"
                      min={Math.max(1, it.cantidadRecibida)}
                      value={it.cantidadEsperada}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        if (!isNaN(val) && val >= Math.max(1, it.cantidadRecibida)) {
                          const next = [...items];
                          next[idx] = { ...it, cantidadEsperada: val };
                          setItems(next);
                        }
                      }}
                      className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-right font-mono font-bold text-slate-900"
                    />
                    {it.cantidadRecibida === 0 && (
                      <button
                        type="button"
                        onClick={() => setItems(items.filter((x) => x.productoId !== it.productoId))}
                        aria-label={`Quitar ${it.productoNombre}`}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <Input
          label="Observaciones (Opcional)"
          value={observaciones}
          onChange={(e) => setObservaciones(e.target.value)}
          placeholder="Ej: Caja frágil, pedido urgente para sector 2..."
        />

        {boxToEdit && (
          <Input
            label="Motivo de modificación (Opcional)"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej: Se retiraron 5 discos en ferretería"
          />
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          {!boxToEdit && (
            <Button type="button" variant="outline" onClick={() => handleSave(true)} loading={loading}>
              Guardar Borrador
            </Button>
          )}
          <Button
            type="button"
            onClick={() => handleSave(false)}
            loading={loading}
            icon={<PackagePlus className="w-4 h-4" />}
          >
            {boxToEdit ? 'Guardar Cambios' : 'Confirmar Preparación'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
