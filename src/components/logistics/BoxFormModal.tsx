import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Producto } from '@/types/product';
import { CajaLogistica, BoxItem, MAX_ITEMS_PER_BOX } from '@/types/logistics';
import { LogisticsProductPicker } from './LogisticsProductPicker';
import { formatBrandLabel } from '@/utils/brand';
import { useToast } from '@/context/ToastContext';
import {
  Trash2,
  PackagePlus,
  Printer,
  CheckCircle2,
  Eye,
  Plus,
  Minus,
  AlertTriangle,
  MessageSquarePlus,
  ChevronUp,
} from 'lucide-react';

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
  const [qtyDrafts, setQtyDrafts] = useState<Record<string, string>>({});
  const [observaciones, setObservaciones] = useState('');
  const [showNotes, setShowNotes] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [loading, setLoading] = useState(false);
  const [createdBox, setCreatedBox] = useState<CajaLogistica | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [mobileTab, setMobileTab] = useState<'search' | 'cart'>('search');
  const submittingRef = useRef(false);

  useEffect(() => {
    if (boxToEdit && isOpen) {
      const nextItems = boxToEdit.items.map((i) => ({ ...i }));
      setItems(nextItems);
      setQtyDrafts(Object.fromEntries(nextItems.map((i) => [i.productoId, String(i.cantidadEsperada)])));
      setObservaciones(boxToEdit.observaciones || '');
      setShowNotes(Boolean(boxToEdit.observaciones?.trim()));
      setMotivo('');
    } else if (isOpen) {
      setItems([]);
      setQtyDrafts({});
      setObservaciones('');
      setShowNotes(false);
      setMotivo('');
    }
    setSearch('');
    setQtyStr('');
    setSelectedProd(null);
    setCreatedBox(null);
    setConfirmDiscard(false);
    setMobileTab('search');
    submittingRef.current = false;
  }, [boxToEdit, isOpen]);

  const cartQuantities = useMemo(
    () => Object.fromEntries(items.map((i) => [i.productoId, i.cantidadEsperada])),
    [items]
  );

  const itemErrors = useMemo(() => {
    const map: Record<string, string> = {};
    for (const it of items) {
      const minAllowed = Math.max(1, it.cantidadRecibida || 0);
      const raw = qtyDrafts[it.productoId] ?? String(it.cantidadEsperada);
      if (raw.trim() === '') {
        map[it.productoId] = `Ingresá una cantidad (mín. ${minAllowed})`;
        continue;
      }
      const parsed = Number(raw);
      if (!Number.isInteger(parsed) || parsed < minAllowed) {
        map[it.productoId] = `Mínimo ${minAllowed} unidad${minAllowed === 1 ? '' : 'es'}`;
      }
    }
    return map;
  }, [items, qtyDrafts]);

  const hasInvalidItems = Object.keys(itemErrors).length > 0;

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
      setQtyDrafts((prev) => ({ ...prev, [prod.id]: String(nextQty) }));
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
      setQtyDrafts((prev) => ({ ...prev, [prod.id]: String(qty) }));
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
    if (!qtyStr.trim() || Number.isNaN(qty) || qty <= 0) {
      showToast('Ingresá una cantidad mayor a 0', 'warning');
      return;
    }
    addProductWithQty(selectedProd, qty);
    setSearch('');
  };

  const setItemQuantity = (productoId: string, nextQty: number) => {
    setItems((prev) =>
      prev.map((x) => (x.productoId === productoId ? { ...x, cantidadEsperada: nextQty } : x))
    );
    setQtyDrafts((prev) => ({ ...prev, [productoId]: String(nextQty) }));
  };

  const handleDraftChange = (it: BoxItem, raw: string) => {
    if (!/^\d*$/.test(raw)) return;
    setQtyDrafts((prev) => ({ ...prev, [it.productoId]: raw }));
    const minAllowed = Math.max(1, it.cantidadRecibida || 0);
    const parsed = parseInt(raw, 10);
    if (raw.trim() !== '' && !Number.isNaN(parsed) && parsed >= minAllowed) {
      setItems((prev) =>
        prev.map((x) => (x.productoId === it.productoId ? { ...x, cantidadEsperada: parsed } : x))
      );
    }
  };

  const removeItem = (productoId: string) => {
    setItems((prev) => prev.filter((x) => x.productoId !== productoId));
    setQtyDrafts((prev) => {
      const next = { ...prev };
      delete next[productoId];
      return next;
    });
  };

  const handleSave = async (asDraft = false) => {
    if (submittingRef.current) return;
    if (items.length === 0) {
      showToast('Agregá al menos un producto a la caja', 'warning');
      return;
    }
    if (hasInvalidItems) {
      setMobileTab('cart');
      showToast('Revisá las cantidades marcadas antes de confirmar.', 'error');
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

  const hasUnsavedChanges =
    !createdBox &&
    (boxToEdit
      ? JSON.stringify(items) !== JSON.stringify(boxToEdit.items) ||
        observaciones !== (boxToEdit.observaciones || '')
      : items.length > 0 || observaciones.trim().length > 0);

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
                setQtyDrafts({});
                setObservaciones('');
                setShowNotes(false);
                setSearch('');
                setQtyStr('');
                setSelectedProd(null);
                setMobileTab('search');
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
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/90 text-blue-950 px-3 py-2 text-xs sm:text-sm">
            <PackagePlus className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
            <p className="leading-snug">
              <strong>Preparar una caja no modifica el stock del depósito.</strong> El stock sube al confirmar la recepción física.
            </p>
          </div>

          {confirmDiscard && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950"
            >
              <span className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Tenés {items.length} producto{items.length === 1 ? '' : 's'} sin guardar. ¿Salir igual?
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

          {/* Conmutador compacto solo en móvil para evitar scroll doble con teclado virtual */}
          <div className="grid grid-cols-2 gap-1.5 lg:hidden bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setMobileTab('search')}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                mobileTab === 'search' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              Buscar productos
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('cart')}
              className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer tabular-nums ${
                mobileTab === 'cart' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              En caja ({items.length} · {totalUnits} u.)
            </button>
          </div>

          {/* Dos columnas en escritorio: buscador izquierda, productos seleccionados derecha */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-3.5 items-start">
            <div className={`space-y-2.5 ${mobileTab === 'cart' ? 'hidden lg:block' : ''}`}>
              <LogisticsProductPicker
                products={products}
                search={search}
                selected={selectedProd}
                quantity={qtyStr}
                mode="box"
                cartQuantities={cartQuantities}
                onSearch={setSearch}
                onSelect={setSelectedProd}
                onQuantity={setQtyStr}
                onAdd={handleAddItem}
                onQuickAdd={addProductWithQty}
              />

              {/* Observaciones desplegables para no interrumpir el flujo */}
              <div className="pt-0.5">
                {!showNotes ? (
                  <button
                    type="button"
                    onClick={() => setShowNotes(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-indigo-700 py-1 px-2 rounded-lg hover:bg-indigo-50/70 transition-colors cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    + Agregar observación{boxToEdit ? ' / motivo' : ''}
                  </button>
                ) : (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">Observaciones</span>
                      <button
                        type="button"
                        onClick={() => setShowNotes(false)}
                        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Ocultar <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <Input
                      aria-label="Observaciones (Opcional)"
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
                )}
              </div>
            </div>

            {/* Productos seleccionados — altura optimizada para ver 7-9+ ítems en escritorio */}
            <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-white ${mobileTab === 'search' ? 'hidden lg:block' : ''}`}>
              <div className="bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 flex flex-wrap gap-1.5 justify-between border-b border-slate-100">
                <span>Productos seleccionados ({items.length}/{MAX_ITEMS_PER_BOX})</span>
                <span className="tabular-nums text-indigo-700">{totalUnits} unidades</span>
              </div>
              {items.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  Buscá un artículo y sumalo al instante con <strong>+1</strong>, <strong>+5</strong> o <strong>+10</strong>.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[52dvh] lg:max-h-[58dvh] overflow-y-auto">
                  {items.map((it) => {
                    const minAllowed = Math.max(1, it.cantidadRecibida || 0);
                    const draft = qtyDrafts[it.productoId] ?? String(it.cantidadEsperada);
                    const rowError = itemErrors[it.productoId];
                    return (
                      <div
                        key={it.productoId}
                        className={`px-3 py-2 flex flex-col gap-1.5 text-sm ${rowError ? 'bg-rose-50/50' : ''}`}
                      >
                        <p className="font-semibold text-slate-900 leading-snug break-words text-[13px]">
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
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Restar 1 a ${it.productoNombre}`}
                              disabled={it.cantidadEsperada <= minAllowed}
                              onClick={() => setItemQuantity(it.productoId, Math.max(minAllowed, it.cantidadEsperada - 1))}
                              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Cantidad de ${it.productoNombre}`}
                              value={draft}
                              onChange={(e) => handleDraftChange(it, e.target.value)}
                              className={`h-8 w-14 rounded-lg border px-1.5 text-center font-mono text-sm font-bold ${
                                rowError
                                  ? 'border-rose-400 bg-white text-rose-700'
                                  : 'border-slate-300 bg-white text-slate-900'
                              }`}
                            />
                            <button
                              type="button"
                              aria-label={`Sumar 1 a ${it.productoNombre}`}
                              onClick={() => setItemQuantity(it.productoId, it.cantidadEsperada + 1)}
                              className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            {it.cantidadRecibida === 0 && (
                              <button
                                type="button"
                                onClick={() => removeItem(it.productoId)}
                                aria-label={`Quitar ${it.productoNombre}`}
                                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                        {rowError && (
                          <p role="alert" className="text-[11px] font-semibold text-rose-700">
                            {rowError}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Pie fijo compacto (1 fila principal en móvil y escritorio) */}
          <div className="sticky bottom-0 bg-white pt-2.5 border-t border-slate-200 flex items-center justify-between gap-2">
            <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2 min-w-0">
              <span className="text-xs font-bold text-slate-800 tabular-nums truncate">
                {items.length} prod. · <span className="text-indigo-700">{totalUnits} u.</span>
              </span>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={requestClose}
                  disabled={loading}
                  className="whitespace-nowrap text-slate-500 hover:text-slate-800 font-semibold cursor-pointer disabled:opacity-40"
                >
                  Cancelar
                </button>
                {!boxToEdit && (
                  <>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => handleSave(true)}
                      disabled={loading || items.length === 0 || hasInvalidItems}
                      className="whitespace-nowrap text-indigo-700 hover:text-indigo-900 font-semibold cursor-pointer disabled:opacity-40"
                    >
                      <span className="hidden sm:inline">Guardar </span>Borrador
                    </button>
                  </>
                )}
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              onClick={() => handleSave(false)}
              loading={loading}
              disabled={items.length === 0 || hasInvalidItems}
              icon={<PackagePlus className="w-4 h-4" />}
              className="shrink-0"
            >
              {boxToEdit ? 'Guardar Cambios' : 'Confirmar Preparación'}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
};
