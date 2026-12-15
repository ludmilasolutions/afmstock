import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Producto, ProductoInput } from '@/types/product';
import { findPotentialDuplicates } from '@/search/duplicateDetector';
import { useToast } from '@/context/ToastContext';
import { AlertTriangle, ExternalLink, ArrowDownCircle } from 'lucide-react';

interface ProductFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  productToEdit?: Producto | null;
  existingProducts?: Producto[];
  onOpenExisting?: (p: Producto) => void;
  onQuickEntry?: (p: Producto) => void;
  onSave: (data: ProductoInput) => Promise<void>;
}

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  isOpen,
  onClose,
  productToEdit,
  existingProducts = [],
  onOpenExisting,
  onQuickEntry,
  onSave,
}) => {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState<ProductoInput>({
    codigo: '',
    nombre: '',
    cantidad: 0,
    stockMinimo: 5,
    categoria: '',
    ubicacion: '',
    marca: '',
    proveedor: '',
    notas: '',
  });

  const [cantidadInput, setCantidadInput] = useState<string>('');
  const [stockMinimoInput, setStockMinimoInput] = useState<string>('5');

  const potentialDuplicates = useMemo(() => {
    if (!isOpen || existingProducts.length === 0) return [];
    if (formData.nombre.trim().length < 3 && !(formData.codigo || '').trim()) return [];
    return findPotentialDuplicates(
      {
        nombre: formData.nombre,
        codigo: formData.codigo,
        marca: formData.marca,
        categoria: formData.categoria,
      },
      existingProducts,
      productToEdit?.id,
      4
    );
  }, [isOpen, existingProducts, formData.nombre, formData.codigo, formData.marca, formData.categoria, productToEdit?.id]);

  useEffect(() => {
    if (productToEdit) {
      setFormData({
        codigo: productToEdit.codigo || '',
        nombre: productToEdit.nombre || '',
        cantidad: productToEdit.cantidad ?? 0,
        stockMinimo: productToEdit.stockMinimo ?? 5,
        categoria: productToEdit.categoria || '',
        ubicacion: productToEdit.ubicacion || '',
        marca: productToEdit.marca || '',
        proveedor: productToEdit.proveedor || '',
        notas: productToEdit.notas || '',
      });
      setCantidadInput(String(productToEdit.cantidad ?? 0));
      setStockMinimoInput(String(productToEdit.stockMinimo ?? 5));
    } else {
      setFormData({
        codigo: '',
        nombre: '',
        cantidad: 0,
        stockMinimo: 5,
        categoria: '',
        ubicacion: '',
        marca: '',
        proveedor: '',
        notas: '',
      });
      setCantidadInput('');
      setStockMinimoInput('5');
    }
  }, [productToEdit, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nombre.trim()) {
      showToast('El nombre del producto es obligatorio', 'warning');
      return;
    }

    const parsedCantidad = cantidadInput.trim() === '' ? 0 : parseInt(cantidadInput, 10);
    const parsedStockMinimo = stockMinimoInput.trim() === '' ? 5 : parseInt(stockMinimoInput, 10);

    if (isNaN(parsedCantidad) || parsedCantidad < 0 || isNaN(parsedStockMinimo) || parsedStockMinimo < 0) {
      showToast('Ingresá cantidades válidas mayores o iguales a 0', 'warning');
      return;
    }

    try {
      setLoading(true);
      await onSave({
        ...formData,
        nombre: formData.nombre.trim(),
        codigo: formData.codigo?.trim() || '',
        cantidad: parsedCantidad,
        stockMinimo: parsedStockMinimo,
      });
      onClose();
    } catch (err: any) {
      showToast(err.message || 'Error al guardar el producto', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={productToEdit ? 'Editar Producto' : 'Nuevo Producto'}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Input
              label="Nombre del Producto *"
              required
              value={formData.nombre}
              onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
              placeholder="Ej: Tornillo Phillips 1/2"
            />

            {/* Detección inteligente en vivo de posibles duplicados */}
            {potentialDuplicates.length > 0 && (
              <div className="mt-2.5 p-3 rounded-2xl bg-amber-50/90 border border-amber-200 flex flex-col gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>Posibles productos ya existentes en el depósito:</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {potentialDuplicates.map((m) => (
                    <div
                      key={m.product.id}
                      className="bg-white rounded-xl p-2.5 border border-amber-200/80 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{m.product.nombre}</p>
                        <p className="text-[11px] text-slate-600">
                          <span className="font-mono">{m.product.codigo || 'S/C'}</span> · Stock: <strong>{m.product.cantidad ?? 0}</strong> · {m.reasons[0]}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {onQuickEntry && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onQuickEntry(m.product);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold border border-emerald-200 cursor-pointer"
                            title="Registrar entrada sobre este producto"
                          >
                            <ArrowDownCircle className="w-3.5 h-3.5" />
                            <span>Entrada</span>
                          </button>
                        )}
                        {onOpenExisting && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenExisting(m.product);
                            }}
                            className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-50 cursor-pointer"
                            title="Ver ficha del producto existente"
                            aria-label={`Ver ficha de ${m.product.nombre}`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <Input
              label="Código de producto"
              value={formData.codigo}
              onChange={(e) => setFormData({ ...formData, codigo: e.target.value })}
              placeholder="Auto-generado si queda vacío"
              helperText="Vacío para PROD-XXXX"
            />
          </div>

          <div>
            <Input
              label="Categoría"
              value={formData.categoria}
              onChange={(e) => setFormData({ ...formData, categoria: e.target.value })}
              placeholder="Ej: Herramientas, Fijaciones..."
            />
          </div>

          <div>
            <Input
              label="Cantidad Actual"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              placeholder="0"
              value={cantidadInput}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '' || /^\d+$/.test(val)) {
                  setCantidadInput(val);
                }
              }}
              disabled={!!productToEdit}
              helperText={productToEdit ? 'Modificar vía Ajuste o Movimiento' : undefined}
            />
          </div>

          <div>
            <Input
              label="Stock Mínimo Alerta"
              type="number"
              inputMode="numeric"
              min="0"
              step="1"
              value={stockMinimoInput}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '' || /^\d+$/.test(val)) {
                  setStockMinimoInput(val);
                }
              }}
              placeholder="5"
            />
          </div>

          <div>
            <Input
              label="Ubicación Depósito"
              value={formData.ubicacion}
              onChange={(e) => setFormData({ ...formData, ubicacion: e.target.value })}
              placeholder="Ej: Estante A2, Pasillo 3"
            />
          </div>

          <div>
            <Input
              label="Marca"
              value={formData.marca}
              onChange={(e) => setFormData({ ...formData, marca: e.target.value })}
              placeholder="Ej: Stanley, 3M, Tigre"
            />
          </div>

          <div className="col-span-2">
            <Input
              label="Proveedor"
              value={formData.proveedor}
              onChange={(e) => setFormData({ ...formData, proveedor: e.target.value })}
              placeholder="Nombre de proveedor habitual"
            />
          </div>

          <div className="col-span-2">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Notas Adicionales
            </label>
            <textarea
              rows={2}
              value={formData.notas}
              onChange={(e) => setFormData({ ...formData, notas: e.target.value })}
              placeholder="Observaciones, medidas, compatibilidades..."
              className="w-full rounded-xl border border-slate-200 hover:border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 shadow-xs"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button type="submit" loading={loading}>
            {productToEdit ? 'Guardar Cambios' : 'Crear Producto'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
