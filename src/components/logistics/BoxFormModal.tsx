import React, { useState, useEffect, useRef } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Producto } from '@/types/product';
import { CajaLogistica, BoxItem, MAX_ITEMS_PER_BOX } from '@/types/logistics';
import { LogisticsProductPicker } from './LogisticsProductPicker';
import { formatBrandLabel } from '@/utils/brand';
import { useToast } from '@/context/ToastContext';
import { Trash2, PackagePlus, Printer, CheckCircle2, Eye, Plus, Minus, AlertTriangle } from 'lucide-react';

interface BoxFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: Producto[];
  boxToEdit?: CajaLogistica | null;
  onCreateBox: (params: { items: Omit<BoxItem, 'cantidadRecibida'>[]; observaciones?: string; asDraft?: boolean }) => Promise<{ id: string; codigo: string }>;
  onUpdateBox: (params: { boxId: string; items: BoxItem[]; observaciones?: string; motivo?: string }) => Promise<void>;
  onPrintCreatedBox?: (box: CajaLogistica) => void;
  onViewBoxes?: () => void;
}

export const BoxFormModal: React.FC<BoxFormModalProps> = ({
  isOpen,
  onClose,
  products,
  boxToEdit,
  onCreateBox,
  onUpdateBox,
  onPrintCreatedBox,
  onViewBoxes,
}) => {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [qtyStr, setQtyStr] = useState('');
  const [selectedProd, setSelectedProd] = useState<Producto | null>(null);
  const [items, setItems] = useState<BoxItem[]>([]);
  const [observaciones, setObservaciones] = useState('');
  const [motivo, setMotivo] = useState('');
  const [loading, setLoading] = useState(false);
  const [createdBox, setCreatedBox] = useState<CajaLogistica | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const submittingRef = useRef(false);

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
    setCreatedBox(null);
    setConfirmDiscard(false);
    submittingRef.current = false;
  }, [boxToEdit, isOpen]);

  const addProductWithQty = (prod: Producto, qty: number) => {
    const existingIdx = items.findIndex((i) => i.productoId === prod.id);
    if (existingIdx >= 0) {
      const updated = [...items];
      const nextQty = updated[existingIdx].cantidadEsperada + qty;
      updated[existingIdx] = {
        ...updated[existingIdx],
        cantidadEsperada: nextQty,
      };
      setItems(updated);
      showToast(`Sumaste +${qty} a "${prod.nombre}" (ahora ${nextQty} u.)`, 'info');
    } else {
      if (items.length >= MAX_ITEMS_PER_BOX) {
        showToast(`Máximo ${MAX_ITEMS_PER_BOX} productos por caja`, 'warning');
        return;
      }
      setItems([
        ...items,
        {
          productoId: prod.id,
          productoNombre: prod.nombre,
          productoCodigo: prod.codigo || '',
          ...(prod.marca ? { productoMarca: prod.marca } : {}),
          cantidadEsperada: qty,
          cantidadRecibida: 0,
        },
      ]);
    }
    setSelectedProd(null);
    setSearch('');
    setQtyStr('');
    setConfirmDiscard(false);
  };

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
    addProductWithQty(selectedProd, qty);
  };

  const handleSave = async (asDraft = false) => {
    if (submittingRef.current) return;
    if (items.length === 0) {
      showToast('Agregá al menos un producto a la caja', 'warning');
      return;
    }
    try {
      submittingRef.current = true;
      setLoading(true);
      if (boxToEdit) {
        await onUpdateBox({ boxId: boxToEdit.id, items, observaciones, motivo });
        showToast(`Caja ${boxToEdit.codigo} actualizada (sin modificar stock)`, 'success');
        onClose();
      } else {
        const res = await onCreateBox({
          items: items.map(({ cantidadRecibida: _r, ...rest }) => rest),
          observaciones,
          asDraft,
        });
        showToast(`Caja ${res.codigo} creada (pendiente de ingreso a depósito)`, 'success');
        setCreatedBox({
          id: res.id,
          codigo: res.codigo,
          estado: asDraft ? 'borrador' : 'preparada',
          version: 1,
          items: items.map((it) => ({ ...it, cantidadRecibida: 0 })),
          observaciones,
          fechaCreacion: new Date().toISOString(),
        });
      }
    } catch (err: any) {
      showToast(err.message || 'Error al guardar la caja. Verificá tu conexión e intentá nuevamente.', 'error');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const hasUnsavedChanges = !createdBox && (
    boxToEdit
      ? JSON.stringify(items) !== JSON.stringify(boxToEdit.items) || observaciones !== (boxToEdit.observaciones || '')
      : items.length > 0 || observaciones.trim().length > 0
  );

  const requestClose = () => {
    if (loading) return;
    if (hasUnsavedChanges && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const totalUnits = items.reduce((acc, i) => acc + i.cantidadEsperada, 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={requestClose}
      title={
        createdBox
          ? `Caja ${createdBox.codigo} lista`
          : boxToEdit
          ? `Editar Caja ${boxToEdit.codigo}`
          : 'Preparar Nueva Caja'
      }
      maxWidth={createdBox ? 'md' : '2xl'}
    >
      {createdBox ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center space-y-1.5">
            <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
            <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
              {createdBox.estado === 'borrador' ? 'Borrador guardado' : 'Caja preparada con éxito'}
            </p>
            <p className="font-mono text-2xl font-black text-slate-900">{createdBox.codigo}</p>
            <p className="text-sm text-slate-700">
              <strong>{createdBox.items.length}</strong> producto{createdBox.items.length === 1 ? '' : 's'} ·{' '}
              <strong>{createdBox.items.reduce((acc, it) => acc + it.cantidadEsperada, 0)}</strong> unidades totales
            </p>
            <p className="text-xs font-semibold text-emerald-900 pt-1">
              Preparar una caja no modifica el stock del depósito.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {onPrintCreatedBox && (
              <Button
                type="button"
                variant="primary"
                icon={<Printer className="w-4 h-4" />}
                onClick={() => {
                  const boxRef = createdBox;
                  onClose();
                  onPrintCreatedBox(boxRef);
                }}
              >
                Imprimir etiqueta
              </Button>
            )}
            {onViewBoxes && (
              <Button
                type="button"
                variant="outline"
                icon={<Eye className="w-4 h-4" />}
                onClick={() => {
                  onClose();
                  onViewBoxes();
                }}
              >
                Ver caja
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              icon={<PackagePlus className="w-4 h-4" />}
              onClick={() => {
                setCreatedBox(null);
                setItems([]);
                setObservaciones('');
                setSearch('');
                setQtyStr('');
                setSelectedProd(null);
              }}
            >
              Preparar otra caja
            </Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              Finalizar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-blue-200 bg-blue-50 text-blue-950 p-3 text-sm">
            <PackagePlus className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              <strong>Preparar una caja no modifica el stock del depósito.</strong> Las existencias recién aumentan cuando se confirma su recepción física.
            </p>
          </div>

          {confirmDiscard && (
            <div role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Tenés {items.length} producto{items.length === 1 ? '' : 's'} sin guardar en esta caja. ¿Querés salir igual?
              </span>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setConfirmDiscard(false)}>
                  Seguir editando
                </Button>
                <Button type="button" size="sm" variant="danger" onClick={onClose}>
                  Descartar cambios
                </Button>
              </div>
            </div>
          )}

          {/* Dos columnas en escritorio: buscador izquierda, carrito derecha */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <div className="space-y-3">
              <LogisticsProductPicker
                products={products}
                search={search}
                selected={selectedProd}
                quantity={qtyStr}
                mode="box"
                onSearch={setSearch}
                onSelect={setSelectedProd}
                onQuantity={setQtyStr}
                onAdd={handleAddItem}
                onQuickAddOne={(p) => addProductWithQty(p, 1)}
              />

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
            </div>

            {/* Productos seleccionados */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 flex flex-wrap gap-1.5 justify-between border-b border-slate-100">
                <span>Productos seleccionados ({items.length}/{MAX_ITEMS_PER_BOX})</span>
                <span className="tabular-nums text-indigo-700">{totalUnits} unidades</span>
              </div>
              {items.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  Buscá un artículo a la izquierda y agregalo con <strong>Enter</strong> o <strong>+1</strong>.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 lg:max-h-[42dvh] lg:overflow-y-auto">
                  {items.map((it) => {
                    const minAllowed = Math.max(1, it.cantidadRecibida || 0);
                    return (
                      <div key={it.productoId} className="p-3 flex flex-col gap-2 text-sm">
                        <p className="font-semibold text-slate-900 leading-snug break-words">
                          {it.productoNombre}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-slate-600 min-w-0">
                            <span className="font-semibold text-indigo-700">
                              {it.productoMarca?.trim() ? formatBrandLabel(it.productoMarca) : 'Sin marca'}
                            </span>
                            {' · '}
                            <span className="font-mono">{it.productoCodigo || 'Sin código'}</span>
                            {it.cantidadRecibida > 0 && (
                              <span className="text-emerald-700 font-semibold"> · Recibidos: {it.cantidadRecibida}</span>
                            )}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              aria-label={`Restar 1 a ${it.productoNombre}`}
                              disabled={it.cantidadEsperada <= minAllowed}
                              onClick={() =>
                                setItems(
                                  items.map((x) =>
                                    x.productoId === it.productoId
                                      ? { ...x, cantidadEsperada: Math.max(minAllowed, x.cantidadEsperada - 1) }
                                      : x
                                  )
                                )
                              }
                              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="number"
                              inputMode="numeric"
                              aria-label={`Cantidad de ${it.productoNombre}`}
                              min={minAllowed}
                              value={it.cantidadEsperada}
                              onChange={(e) => {
                                const parsed = parseInt(e.target.value, 10);
                                if (!isNaN(parsed) && parsed >= minAllowed) {
                                  setItems(
                                    items.map((x) =>
                                      x.productoId === it.productoId ? { ...x, cantidadEsperada: parsed } : x
                                    )
                                  );
                                }
                              }}
                              className="min-h-9 w-16 rounded-xl border border-slate-300 px-1.5 py-1 text-center font-mono font-bold text-slate-900"
                            />
                            <button
                              type="button"
                              aria-label={`Sumar 1 a ${it.productoNombre}`}
                              onClick={() =>
                                setItems(
                                  items.map((x) =>
                                    x.productoId === it.productoId
                                      ? { ...x, cantidadEsperada: x.cantidadEsperada + 1 }
                                      : x
                                  )
                                )
                              }
                              className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            {it.cantidadRecibida === 0 && (
                              <button
                                type="button"
                                onClick={() => setItems(items.filter((x) => x.productoId !== it.productoId))}
                                aria-label={`Quitar ${it.productoNombre}`}
                                className="grid h-9 w-9 place-items-center rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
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
              <span>{items.length} producto{items.length === 1 ? '' : 's'} diferente{items.length === 1 ? '' : 's'}</span>
              {' · '}
              <strong className="text-indigo-700 tabular-nums">{totalUnits} unidades</strong>
            </div>
            <div className="grid grid-cols-1 sm:flex sm:flex-wrap sm:justify-end gap-2">
              <Button type="button" variant="secondary" onClick={requestClose} disabled={loading}>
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
        </div>
      )}
    </Modal>
  );
};
