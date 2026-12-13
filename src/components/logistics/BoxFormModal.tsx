import React, { useState, useEffect } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Producto } from '@/types/product';
import { CajaLogistica, BoxItem, MAX_ITEMS_PER_BOX } from '@/types/logistics';
import { LogisticsProductPicker } from './LogisticsProductPicker';
import { useToast } from '@/context/ToastContext';
import { Trash2, PackagePlus } from 'lucide-react';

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
      if (items.length >= MAX_ITEMS_PER_BOX) {
        showToast(`Máximo ${MAX_ITEMS_PER_BOX} productos por caja`, 'warning');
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
        <div className="flex items-start gap-2.5 rounded-2xl border border-blue-200 bg-blue-50 text-blue-950 p-3 text-sm">
          <PackagePlus className="h-5 w-5 shrink-0" aria-hidden="true" />
          <p>
            <strong>Preparar o editar una caja no modifica el stock.</strong> Se suma cuando confirmás la recepción física.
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
          onAdd={handleAddItem}
        />

        <div className="overflow-hidden rounded-2xl border border-slate-200">
          <div className="bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 flex flex-wrap gap-1.5 justify-between">
            <span>Contenido ({items.length}/{MAX_ITEMS_PER_BOX} artículos)</span>
            <span className="font-mono">{totalUnits} unidades</span>
          </div>
          {items.length === 0 ? (
            <div className="px-3 py-5 text-center text-sm text-slate-600">
              Todavía no agregaste productos a esta caja.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {items.map((it, idx) => (
                <div key={it.productoId} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div className="min-w-0 flex-1 basis-32 [overflow-wrap:anywhere]">
                    <p className="font-semibold text-slate-900">{it.productoNombre}</p>
                    <p className="text-xs tabular-nums text-slate-500">
                      {it.productoCodigo || 'S/C'}
                      {it.cantidadRecibida > 0 && ` · Ya recibidas: ${it.cantidadRecibida}`}
                    </p>
                  </div>
                  <div className="ml-auto flex items-center gap-2 flex-shrink-0">
                    <input
                      type="number"
                      inputMode="numeric"
                      aria-label={`Cantidad de ${it.productoNombre}`}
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
                      className="min-h-11 w-24 rounded-xl border border-slate-300 px-2 py-1 text-right font-mono font-bold text-slate-900"
                    />
                    {it.cantidadRecibida === 0 && (
                      <button
                        type="button"
                        onClick={() => setItems(items.filter((x) => x.productoId !== it.productoId))}
                        aria-label={`Quitar ${it.productoNombre}`}
                        className="grid h-11 w-11 place-items-center rounded-xl text-slate-600 hover:bg-rose-50 hover:text-rose-700"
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

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:justify-end gap-2 pt-3 border-t border-slate-100">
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
