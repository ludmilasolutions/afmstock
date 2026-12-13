import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Producto } from '@/types/product';
import { CajaLogistica, TrasladoLogistico, RetiroMultiple, BoxItem, RetiroItem } from '@/types/logistics';
import { BoxFormModal } from '@/components/logistics/BoxFormModal';
import { BoxReceiveModal } from '@/components/logistics/BoxReceiveModal';
import { ThermalReceiptModal } from '@/components/logistics/ThermalReceiptModal';
import { MultiWithdrawalModal } from '@/components/logistics/MultiWithdrawalModal';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { Modal } from '@/components/common/Modal';
import { useToast } from '@/context/ToastContext';
import { formatDate } from '@/utils/formatters';
import {
  PackagePlus,
  Truck,
  CheckCircle2,
  Printer,
  Edit3,
  ShoppingCart,
  Search,
  QrCode,
  Ban,
} from 'lucide-react';

interface LogisticsViewProps {
  products: Producto[];
  boxes: CajaLogistica[];
  transfers: TrasladoLogistico[];
  withdrawals: RetiroMultiple[];
  initialBoxCode?: string | null;
  onClearInitialBoxCode?: () => void;
  quickAction?: { type: 'prepare' | 'withdraw'; nonce: number } | null;
  onCreateBox: (params: { items: Omit<BoxItem, 'cantidadRecibida'>[]; observaciones?: string; asDraft?: boolean }) => Promise<{ id: string; codigo: string }>;
  onUpdateBox: (params: { boxId: string; items: BoxItem[]; observaciones?: string; motivo?: string }) => Promise<void>;
  onTransitionBox: (boxId: string, status: 'preparada' | 'en_traslado' | 'cancelada', motivo?: string) => Promise<void>;
  onPrintRequest: (boxId: string, version: number) => Promise<void>;
  onCreateTransfer: (params: { cajaIds: string[]; observaciones?: string }) => Promise<{ id: string; codigo: string }>;
  onReceiveBox: (params: {
    boxId: string;
    expectedVersion: number;
    quantitiesByProductId: Record<string, number>;
    nota?: string;
    operationId: string;
  }) => Promise<string>;
  onConfirmWithdrawal: (params: { items: RetiroItem[]; observaciones?: string; operationId: string }) => Promise<{ id: string; codigo: string }>;
}

export const LogisticsView: React.FC<LogisticsViewProps> = ({
  products,
  boxes,
  transfers,
  withdrawals,
  initialBoxCode,
  onClearInitialBoxCode,
  quickAction,
  onCreateBox,
  onUpdateBox,
  onTransitionBox,
  onPrintRequest,
  onCreateTransfer,
  onReceiveBox,
  onConfirmWithdrawal,
}) => {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'pendientes' | 'traslados' | 'retiros' | 'historial'>('pendientes');
  const [searchCode, setSearchCode] = useState('');
  const [selectedForTransfer, setSelectedForTransfer] = useState<string[]>([]);

  const [boxModalOpen, setBoxModalOpen] = useState(false);
  const [boxToEdit, setBoxToEdit] = useState<CajaLogistica | null>(null);
  const [boxToReceive, setBoxToReceive] = useState<CajaLogistica | null>(null);
  const [boxToPrint, setBoxToPrint] = useState<CajaLogistica | null>(null);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);

  // Abrir directamente Preparar Caja o Retiro Múltiple cuando se solicita desde Sidebar / Inicio
  useEffect(() => {
    if (!quickAction) return;
    if (quickAction.type === 'prepare') {
      setBoxToEdit(null);
      setBoxModalOpen(true);
    } else if (quickAction.type === 'withdraw') {
      setWithdrawModalOpen(true);
    }
  }, [quickAction]);

  // Escáner QR con cámara nativa (BarcodeDetector)
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Apertura directa desde QR (?caja=C-000001)
  useEffect(() => {
    if (!initialBoxCode || boxes.length === 0) return;
    const found = boxes.find((b) => b.codigo.toUpperCase() === initialBoxCode.toUpperCase());
    if (found) {
      if (found.estado === 'recibida_completa' || found.estado === 'cancelada') {
        setSearchCode(found.codigo);
        setTab('historial');
        showToast(`Caja ${found.codigo} se encuentra ${found.estado.replace('_', ' ')}`, 'info');
      } else {
        setBoxToReceive(found);
      }
      onClearInitialBoxCode?.();
    }
  }, [initialBoxCode, boxes]);

  useEffect(() => {
    if (!scannerOpen) return;
    let stream: MediaStream | null = null;
    let active = true;
    setScannerError('');

    const start = async () => {
      if (!('BarcodeDetector' in window)) {
        setScannerError('Este navegador no soporta escaneo QR directo. Usá el buscador manual de código (ej. C-000001).');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const detector = new (window as any).BarcodeDetector({ formats: ['qr_code'] });
        const scanLoop = async () => {
          if (!active || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0) {
              const raw = String(codes[0].rawValue || '');
              const match = raw.match(/caja=([A-Z0-9-]+)/i) || raw.match(/(C-\d{6})/i);
              const code = match ? match[1].toUpperCase() : raw.trim().toUpperCase();
              setScannerOpen(false);
              setSearchCode(code);
              const found = boxes.find((b) => b.codigo.toUpperCase() === code);
              if (found && found.estado !== 'cancelada' && found.estado !== 'recibida_completa') {
                setBoxToReceive(found);
              } else {
                showToast(`Código leído: ${code}`, 'info');
              }
              return;
            }
          } catch {
            // frame skip
          }
          requestAnimationFrame(scanLoop);
        };
        requestAnimationFrame(scanLoop);
      } catch {
        setScannerError('No se pudo acceder a la cámara. Verificá los permisos o ingresá el código manualmente.');
      }
    };

    start();
    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [scannerOpen, boxes]);

  const pendingBoxes = useMemo(
    () => boxes.filter((b) => b.estado !== 'recibida_completa' && b.estado !== 'cancelada'),
    [boxes]
  );
  const completedBoxes = useMemo(
    () => boxes.filter((b) => b.estado === 'recibida_completa' || b.estado === 'cancelada'),
    [boxes]
  );

  const filterList = (list: CajaLogistica[]) => {
    const q = searchCode.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (b) =>
        b.codigo.toLowerCase().includes(q) ||
        (b.trasladoCodigo || '').toLowerCase().includes(q) ||
        b.items.some((i) => i.productoNombre.toLowerCase().includes(q))
    );
  };

  const visiblePending = useMemo(() => filterList(pendingBoxes), [pendingBoxes, searchCode]);
  const visibleHistory = useMemo(() => filterList(completedBoxes), [completedBoxes, searchCode]);

  const handleGroupTransfer = async () => {
    if (selectedForTransfer.length === 0) return;
    try {
      const res = await onCreateTransfer({ cajaIds: selectedForTransfer });
      showToast(`Traslado ${res.codigo} creado con ${selectedForTransfer.length} caja(s)`, 'success');
      setSelectedForTransfer([]);
    } catch (err: any) {
      showToast(err.message || 'No se pudo crear el traslado', 'error');
    }
  };

  const statusBadge = (status: CajaLogistica['estado']) => {
    if (status === 'recibida_completa') return <Badge variant="ok" size="sm">Recibida</Badge>;
    if (status === 'recibida_parcial') return <Badge variant="low" size="sm">Parcial</Badge>;
    if (status === 'en_traslado') return <Badge variant="indigo" size="sm">En traslado</Badge>;
    if (status === 'cancelada') return <Badge variant="critical" size="sm">Cancelada</Badge>;
    if (status === 'borrador') return <Badge variant="neutral" size="sm">Borrador</Badge>;
    return <Badge variant="primary" size="sm">Preparada</Badge>;
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Centro de Operaciones Logísticas */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-2xl font-black font-mono text-indigo-600 block">{pendingBoxes.length}</span>
          <span className="text-xs font-semibold text-slate-500">Cajas Pendientes</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-2xl font-black font-mono text-amber-600 block">
            {pendingBoxes.filter((b) => b.estado === 'en_traslado').length}
          </span>
          <span className="text-xs font-semibold text-slate-500">En Traslado</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-2xl font-black font-mono text-emerald-600 block">
            {boxes.filter((b) => b.estado === 'recibida_parcial').length}
          </span>
          <span className="text-xs font-semibold text-slate-500">Recep. Parciales</span>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-2xl font-black font-mono text-slate-900 block">{withdrawals.length}</span>
          <span className="text-xs font-semibold text-slate-500">Retiros Múltiples</span>
        </div>
      </div>

      {/* Acciones principales y buscador por código / QR */}
      <div className="bg-white p-4 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setBoxToEdit(null);
              setBoxModalOpen(true);
            }}
            icon={<PackagePlus className="w-4 h-4" />}
          >
            Preparar Caja
          </Button>
          <Button
            variant="danger"
            onClick={() => setWithdrawModalOpen(true)}
            icon={<ShoppingCart className="w-4 h-4" />}
          >
            Retiro Múltiple
          </Button>
          <Button variant="outline" onClick={() => setScannerOpen(true)} icon={<QrCode className="w-4 h-4" />}>
            Escanear QR
          </Button>
          {selectedForTransfer.length > 0 && (
            <Button variant="warning" onClick={handleGroupTransfer} icon={<Truck className="w-4 h-4" />}>
              Agrupar Traslado ({selectedForTransfer.length})
            </Button>
          )}
        </div>

        <div className="relative">
          <input
            type="text"
            value={searchCode}
            onChange={(e) => setSearchCode(e.target.value)}
            placeholder="Buscar por código manual (C-000001), traslado (T-000001) o producto..."
            className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 focus:bg-white"
          />
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {[
            { id: 'pendientes', label: `Cajas Pendientes (${pendingBoxes.length})` },
            { id: 'traslados', label: `Traslados (${transfers.length})` },
            { id: 'retiros', label: `Retiros (${withdrawals.length})` },
            { id: 'historial', label: `Completadas / Canceladas (${completedBoxes.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
                tab === t.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Contenido por pestaña */}
      {(tab === 'pendientes' || tab === 'historial') && (
        <div className="flex flex-col gap-3">
          {(tab === 'pendientes' ? visiblePending : visibleHistory).length === 0 ? (
            <div className="bg-white rounded-3xl p-10 border border-dashed border-slate-200 text-center text-sm text-slate-500">
              No hay cajas en esta vista.
            </div>
          ) : (
            (tab === 'pendientes' ? visiblePending : visibleHistory).map((box) => {
              const totalExp = box.items.reduce((a, b) => a + b.cantidadEsperada, 0);
              const totalRec = box.items.reduce((a, b) => a + b.cantidadRecibida, 0);
              const isSelected = selectedForTransfer.includes(box.id);

              return (
                <div
                  key={box.id}
                  className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      {tab === 'pendientes' && (box.estado === 'preparada' || box.estado === 'borrador') && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) =>
                            setSelectedForTransfer(
                              e.target.checked
                                ? [...selectedForTransfer, box.id]
                                : selectedForTransfer.filter((id) => id !== box.id)
                            )
                          }
                          aria-label={`Seleccionar caja ${box.codigo} para traslado`}
                          className="w-4 h-4 rounded accent-indigo-600"
                        />
                      )}
                      <span className="font-mono text-base font-black text-slate-900">{box.codigo}</span>
                      {statusBadge(box.estado)}
                      <span className="text-[11px] text-slate-500 font-mono">v{box.version || 1}</span>
                      {box.trasladoCodigo && (
                        <span className="text-[11px] font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md font-bold">
                          {box.trasladoCodigo}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-500">{formatDate(box.fechaCreacion)}</span>
                  </div>

                  <div className="text-xs text-slate-700 flex flex-wrap gap-1.5">
                    {box.items.map((it) => (
                      <span
                        key={it.productoId}
                        className="bg-slate-50 border border-slate-200/80 rounded-lg px-2 py-1"
                      >
                        <strong>{it.productoNombre}</strong>: {it.cantidadRecibida}/{it.cantidadEsperada}
                      </span>
                    ))}
                  </div>

                  {box.observaciones && (
                    <p className="text-xs text-slate-500 italic">"{box.observaciones}"</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <span className="text-xs font-mono text-slate-600">
                      Recibido: <strong>{totalRec}</strong> / {totalExp} u.
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setBoxToPrint(box)}
                        icon={<Printer className="w-3.5 h-3.5" />}
                      >
                        {box.ultimaVersionImpresa ? 'Reimprimir' : 'Comprobante'}
                      </Button>

                      {tab === 'pendientes' && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setBoxToEdit(box);
                              setBoxModalOpen(true);
                            }}
                            icon={<Edit3 className="w-3.5 h-3.5" />}
                          >
                            Editar
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => setBoxToReceive(box)}
                            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          >
                            Recibir
                          </Button>
                          {totalRec === 0 && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={async () => {
                                try {
                                  await onTransitionBox(box.id, 'cancelada', 'Cancelada desde logística');
                                  showToast(`Caja ${box.codigo} cancelada`, 'info');
                                } catch (err: any) {
                                  showToast(err.message || 'No se pudo cancelar', 'error');
                                }
                              }}
                              icon={<Ban className="w-3.5 h-3.5 text-rose-600" />}
                            >
                              Cancelar
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'traslados' && (
        <div className="flex flex-col gap-3">
          {transfers.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 border border-dashed border-slate-200 text-center text-sm text-slate-500">
              No hay traslados agrupados todavía. Seleccioná cajas preparadas para agruparlas.
            </div>
          ) : (
            transfers.map((t) => (
              <div key={t.id} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex items-center justify-between gap-3">
                <div>
                  <span className="font-mono font-black text-slate-900">{t.codigo}</span>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Cajas ({t.cajaCodigos.length}): {t.cajaCodigos.join(', ')}
                  </p>
                </div>
                <span className="text-xs text-slate-500">{formatDate(t.fechaCreacion)}</span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'retiros' && (
        <div className="flex flex-col gap-3">
          {withdrawals.length === 0 ? (
            <div className="bg-white rounded-3xl p-10 border border-dashed border-slate-200 text-center text-sm text-slate-500">
              No hay retiros múltiples registrados todavía.
            </div>
          ) : (
            withdrawals.map((r) => (
              <div key={r.id} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-xs flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-black text-rose-700">{r.codigo}</span>
                  <span className="text-xs text-slate-500">{formatDate(r.fechaCreacion)}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {r.items.map((it) => (
                    <span key={it.productoId} className="bg-rose-50 text-rose-900 border border-rose-200/70 px-2 py-0.5 rounded-lg">
                      {it.productoNombre}: <strong>−{it.cantidad}</strong>
                    </span>
                  ))}
                </div>
                {r.observaciones && <p className="text-xs text-slate-500 italic">"{r.observaciones}"</p>}
              </div>
            ))
          )}
        </div>
      )}

      {/* Modales */}
      <BoxFormModal
        isOpen={boxModalOpen}
        onClose={() => setBoxModalOpen(false)}
        products={products}
        boxToEdit={boxToEdit}
        onCreateBox={onCreateBox}
        onUpdateBox={onUpdateBox}
      />

      <BoxReceiveModal
        isOpen={Boolean(boxToReceive)}
        onClose={() => setBoxToReceive(null)}
        box={boxToReceive}
        onConfirmReceive={onReceiveBox}
      />

      <ThermalReceiptModal
        isOpen={Boolean(boxToPrint)}
        onClose={() => setBoxToPrint(null)}
        box={boxToPrint}
        onPrintRequested={onPrintRequest}
      />

      <MultiWithdrawalModal
        isOpen={withdrawModalOpen}
        onClose={() => setWithdrawModalOpen(false)}
        products={products}
        onConfirmWithdrawal={onConfirmWithdrawal}
      />

      <Modal isOpen={scannerOpen} onClose={() => setScannerOpen(false)} title="Escanear Código QR de Caja" maxWidth="sm">
        <div className="flex flex-col gap-3 items-center">
          {scannerError ? (
            <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
              {scannerError}
            </p>
          ) : (
            <video ref={videoRef} className="w-full rounded-2xl bg-black aspect-square object-cover" playsInline muted />
          )}
          <Button variant="secondary" onClick={() => setScannerOpen(false)} className="w-full">
            Cerrar Escáner
          </Button>
        </div>
      </Modal>
    </div>
  );
};
