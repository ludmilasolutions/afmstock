import React, { useState, useEffect } from 'react';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Producto } from '@/types/product';
import { useToast } from '@/context/ToastContext';
import { generateOperationId } from '@/services/inventoryTransactionService';
import { ArrowLeftRight, AlertTriangle, GitMerge } from 'lucide-react';

interface MergeProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  pair: [Producto, Producto] | null;
  onConfirmMerge: (params: {
    primaryId: string;
    secondaryId: string;
    finalStock: number;
    finalName: string;
    finalCodigo?: string;
    finalMarca?: string;
    finalCategoria?: string;
    finalUbicacion?: string;
    motivo: string;
    operationId: string;
  }) => Promise<void>;
}

export const MergeProductModal: React.FC<MergeProductModalProps> = ({
  isOpen,
  onClose,
  pair,
  onConfirmMerge,
}) => {
  const { showToast } = useToast();
  const [swapped, setSwapped] = useState(false);
  const [finalName, setFinalName] = useState('');
  const [finalCodigo, setFinalCodigo] = useState('');
  const [finalMarca, setFinalMarca] = useState('');
  const [finalCategoria, setFinalCategoria] = useState('');
  const [finalUbicacion, setFinalUbicacion] = useState('');
  const [finalStockStr, setFinalStockStr] = useState('');
  const [motivo, setMotivo] = useState('');
  const [loading, setLoading] = useState(false);
  const [operationId, setOperationId] = useState(() => generateOperationId('mrg'));

  const primary = pair ? (swapped ? pair[1] : pair[0]) : null;
  const secondary = pair ? (swapped ? pair[0] : pair[1]) : null;

  useEffect(() => {
    if (pair && isOpen) {
      setSwapped(false);
      setOperationId(generateOperationId('mrg'));
    }
  }, [pair, isOpen]);

  useEffect(() => {
    if (primary && secondary) {
      setFinalName(primary.nombre || '');
      setFinalCodigo(primary.codigo || '');
      setFinalMarca(primary.marca || secondary.marca || '');
      setFinalCategoria(primary.categoria || secondary.categoria || '');
      setFinalUbicacion(primary.ubicacion || secondary.ubicacion || '');
      // No asumir suma automática: exigir confirmación explícita del stock físico real
      setFinalStockStr('');
      setMotivo(`Unificación de duplicado (${secondary.codigo || secondary.nombre})`);
    }
  }, [primary?.id, secondary?.id]);

  if (!primary || !secondary) return null;

  const primStock = primary.cantidad ?? 0;
  const secStock = secondary.cantidad ?? 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedStock = parseInt(finalStockStr, 10);
    if (!finalStockStr.trim() || isNaN(parsedStock) || parsedStock < 0) {
      showToast('Ingresá la existencia física final verificada (0 o mayor)', 'warning');
      return;
    }

    try {
      setLoading(true);
      await onConfirmMerge({
        primaryId: primary.id,
        secondaryId: secondary.id,
        finalStock: parsedStock,
        finalName: finalName.trim(),
        finalCodigo: finalCodigo.trim(),
        finalMarca: finalMarca.trim(),
        finalCategoria: finalCategoria.trim(),
        finalUbicacion: finalUbicacion.trim(),
        motivo: motivo.trim() || 'Unificación de productos duplicados',
        operationId,
      });
      showToast(`Productos unificados en "${finalName.trim()}"`, 'success');
      onClose();
    } catch (err: any) {
      showToast(err.message || 'No se pudo completar la unificación', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Unificación Segura de Duplicados" maxWidth="lg">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Selección Principal vs Secundario */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
          <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-200">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 block mb-1">
              Producto Principal (Se conserva activo)
            </span>
            <p className="text-sm font-bold text-slate-900">{primary.nombre}</p>
            <p className="text-xs font-mono text-slate-600 mt-0.5">
              {primary.codigo || 'S/C'} · Stock: <strong>{primStock}</strong>
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 block mb-1">
              Duplicado (Se archiva y vincula)
            </span>
            <p className="text-sm font-bold text-slate-900">{secondary.nombre}</p>
            <p className="text-xs font-mono text-slate-600 mt-0.5">
              {secondary.codigo || 'S/C'} · Stock: <strong>{secStock}</strong>
            </p>
          </div>
        </div>

        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSwapped(!swapped)}
            icon={<ArrowLeftRight className="w-3.5 h-3.5" />}
          >
            Intercambiar principal y duplicado
          </Button>
        </div>

        {/* Advertencia crítica de existencias */}
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <strong>Verificá el stock físico real:</strong> el sistema NO suma las cantidades automáticamente para evitar duplicar mercadería contada dos veces.
            <div className="flex flex-wrap gap-2 mt-2">
              <button
                type="button"
                onClick={() => setFinalStockStr(String(primStock))}
                className="px-2 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 cursor-pointer"
              >
                Usar principal ({primStock})
              </button>
              <button
                type="button"
                onClick={() => setFinalStockStr(String(primStock + secStock))}
                className="px-2 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 cursor-pointer"
              >
                Usar suma ({primStock + secStock})
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Existencia Física Final Verificada *"
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            required
            placeholder="Ingresá el stock real contado"
            value={finalStockStr}
            onChange={(e) => {
              const v = e.target.value;
              if (v === '' || /^\d+$/.test(v)) setFinalStockStr(v);
            }}
          />
          <Input
            label="Nombre Definitivo *"
            required
            value={finalName}
            onChange={(e) => setFinalName(e.target.value)}
          />
          <Input
            label="Código Definitivo"
            value={finalCodigo}
            onChange={(e) => setFinalCodigo(e.target.value)}
          />
          <Input
            label="Marca"
            value={finalMarca}
            onChange={(e) => setFinalMarca(e.target.value)}
          />
          <Input
            label="Categoría"
            value={finalCategoria}
            onChange={(e) => setFinalCategoria(e.target.value)}
          />
          <Input
            label="Ubicación"
            value={finalUbicacion}
            onChange={(e) => setFinalUbicacion(e.target.value)}
          />
        </div>

        <Input
          label="Motivo de unificación"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
        />

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <Button type="button" variant="secondary" onClick={onClose} disabled={loading}>
            Cancelar
          </Button>
          <Button type="submit" loading={loading} icon={<GitMerge className="w-4 h-4" />}>
            Confirmar Unificación
          </Button>
        </div>
      </form>
    </Modal>
  );
};
