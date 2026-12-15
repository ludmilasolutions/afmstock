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
  Truck,
  Package,
  PackageOpen,
  ArrowUpCircle,
  History,
  CheckCircle2,
  Printer,
  Edit3,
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
  const [boxToCancel, setBoxToCancel] = useState<CajaLogistica | null>(null);
  const [cancelLoading, setCancelLoading] = useState(false);
  const cancelInFlight = useRef(false);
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
      <section className="afm-panel flex flex-col gap-4" aria-label="Consultar cajas, traslados y retiros">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="afm-section-title flex items-center gap-2">
            <Package className="h-5 w-5 shrink-0 text-indigo-600" />
            Logística del depósito
          </h2>
          <Button variant="outline" className="w-full sm:w-auto" onClick={() => setScannerOpen(true)} icon={<QrCode className="w-5 h-5 text-indigo-600" />}>
            Escanear QR de Caja
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" role="group" aria-label="Vista de logística">
          {([
            { id: 'pendientes', label: 'Pendientes', count: pendingBoxes.length, Icon: PackageOpen },
            { id: 'traslados', label: 'Traslados', count: transfers.length, Icon: Truck },
            { id: 'retiros', label: 'Retiros', count: withdrawals.length, Icon: ArrowUpCircle },
            { id: 'historial', label: 'Historial', count: completedBoxes.length, Icon: History },
          ] as const).map(({ id, label, count, Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className={`flex min-h-11 flex-wrap items-center justify-center gap-1.5 rounded-xl border px-1.5 py-2 text-xs font-semibold sm:text-sm ${
                tab === id ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:bg-indigo-50'
              }`}
            >
              <Icon className="hidden h-4 w-4 sm:block" aria-hidden="true" />
              {label}
              <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${tab === id ? 'bg-white/20' : 'bg-indigo-50 text-indigo-800'}`}>
                {count}
              </span>
            </button>
          ))}
        </div>

        {(tab === 'pendientes' || tab === 'historial') && (
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-800" htmlFor="logistics-search">
              {tab === 'pendientes' ? 'Cajas pendientes' : 'Cajas completadas o canceladas'}
            </label>
            <div className="relative">
              <input
                id="logistics-search"
                type="search"
                value={searchCode}
                onChange={(e) => setSearchCode(e.target.value)}
                placeholder="Caja, traslado o producto"
                className="w-full rounded-xl border border-indigo-200 bg-white py-3 pl-10 pr-2 text-base text-slate-900 shadow-xs focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
              <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-indigo-600" />
            </div>
            {tab === 'pendientes' && pendingBoxes.length > 0 && (
              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <span className="rounded-xl bg-blue-50 px-2.5 py-1.5 text-blue-900">
                  En traslado · {pendingBoxes.filter((box) => box.estado === 'en_traslado').length}
                </span>
                <span className="rounded-xl bg-amber-50 px-2.5 py-1.5 text-amber-900">
                  Recepciones parciales · {pendingBoxes.filter((box) => box.estado === 'recibida_parcial').length}
                </span>
              </div>
            )}
          </div>
        )}
        {selectedForTransfer.length > 0 && (
          <Button variant="primary" onClick={handleGroupTransfer} icon={<Truck className="w-4 h-4" />}>
            Agrupar Traslado ({selectedForTransfer.length})
          </Button>
        )}
      </section>

      {/* Contenido por pestaña */}
      {(tab === 'pendientes' || tab === 'historial') && (
        <div className="flex flex-col gap-3">
          {(tab === 'pendientes' ? visiblePending : visibleHistory).length === 0 ? (
            <div className="afm-panel border-dashed text-center text-sm text-slate-600">
              <PackageOpen className="mx-auto mb-2 h-7 w-7 text-indigo-500" />
              {searchCode.trim() ? 'No encontramos cajas con esa búsqueda.' : 'No hay cajas en esta vista.'}
            </div>
          ) : (
            (tab === 'pendientes' ? visiblePending : visibleHistory).map((box) => {
              const totalExp = box.items.reduce((a, b) => a + b.cantidadEsperada, 0);
              const totalRec = box.items.reduce((a, b) => a + b.cantidadRecibida, 0);
              const isSelected = selectedForTransfer.includes(box.id);

              return (
                <div
                  key={box.id}
                  className={`afm-panel flex flex-col gap-3 [overflow-wrap:anywhere] ${isSelected ? 'ring-2 ring-indigo-400' : ''}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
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
                          className="h-6 w-6 cursor-pointer rounded accent-indigo-600"
                        />
                      )}
                      <span className="font-mono text-base font-black text-slate-900">{box.codigo}</span>
                      {statusBadge(box.estado)}
                      <span className="text-xs text-slate-600 tabular-nums">v{box.version || 1}</span>
                      {box.trasladoCodigo && (
                        <span className="text-xs font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md font-bold">
                          {box.trasladoCodigo}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-500">{formatDate(box.fechaCreacion)}</span>
                  </div>

                  <ul className="grid gap-1.5 text-sm lg:grid-cols-2">
                    {box.items.map((it) => (
                      <li key={it.productoId} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2">
                        <span className="min-w-0">
                          <strong className="block text-slate-900">{it.productoNombre}</strong>
                          <span className="text-xs text-slate-600">{[it.productoMarca, it.productoCodigo].filter(Boolean).join(' · ')}</span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-slate-700">
                          <span className="sr-only">Recibido </span>{it.cantidadRecibida} / {it.cantidadEsperada}
                        </span>
                      </li>
                    ))}
                  </ul>

                  {box.observaciones && (
                    <p className="text-sm text-slate-600">{box.observaciones}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                    <span className="text-sm tabular-nums text-slate-700">
                      Recibido: <strong>{totalRec}</strong> / {totalExp} u.
                    </span>
                    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap [&>button]:min-h-11 [&>button]:px-2">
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
                            className="!bg-emerald-700 hover:!bg-emerald-800"
                            onClick={() => setBoxToReceive(box)}
                            icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          >
                            Recibir
                          </Button>
                          {totalRec === 0 && (
                            <Button
                              variant="ghost"
                              className="!text-rose-700 hover:!bg-rose-50"
                              size="sm"
                              onClick={() => setBoxToCancel(box)}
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
            <div className="afm-panel border-dashed text-center text-sm text-slate-600">
              No hay traslados agrupados todavía. Seleccioná cajas preparadas para agruparlas.
            </div>
          ) : (
            transfers.map((t) => (
              <div key={t.id} className="afm-panel flex flex-wrap items-center justify-between gap-3 [overflow-wrap:anywhere]">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Truck className="h-5 w-5 text-indigo-600" />
                    <span className="font-mono font-black text-slate-900">{t.codigo}</span>
                    <Badge variant={t.estado === 'completado' ? 'ok' : t.estado === 'cancelado' ? 'neutral' : 'indigo'}>
                      {t.estado === 'en_traslado' ? 'En traslado' : t.estado}
                    </Badge>
                  </div>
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
            <div className="afm-panel border-dashed text-center text-sm text-slate-600">
              No hay retiros múltiples registrados todavía.
            </div>
          ) : (
            withdrawals.map((r) => (
              <div key={r.id} className="afm-panel flex flex-col gap-3 [overflow-wrap:anywhere]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-mono font-black text-rose-800"><ArrowUpCircle className="h-5 w-5" />{r.codigo}</span>
                  <span className="text-xs text-slate-500">{formatDate(r.fechaCreacion)}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {r.items.map((it) => (
                    <span key={it.productoId} className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-900">
                      {it.productoNombre}: <strong>−{it.cantidad}</strong>
                    </span>
                  ))}
                </div>
                {r.observaciones && <p className="text-sm text-slate-600">{r.observaciones}</p>}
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
        onPrintCreatedBox={(box) => setBoxToPrint(box)}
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

      <Modal
        isOpen={Boolean(boxToCancel)}
        onClose={() => {
          if (!cancelInFlight.current) setBoxToCancel(null);
        }}
        title="¿Querés cancelar esta caja?"
        maxWidth="sm"
      >
        {boxToCancel && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-2 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-base font-black text-slate-900">{boxToCancel.codigo}</span>
                {statusBadge(boxToCancel.estado)}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-slate-700">
                <div className="rounded-xl bg-white/80 px-2.5 py-2 border border-rose-100">
                  <span className="block text-slate-500">Productos</span>
                  <strong className="text-sm font-bold text-slate-900">{boxToCancel.items.length}</strong>
                </div>
                <div className="rounded-xl bg-white/80 px-2.5 py-2 border border-rose-100">
                  <span className="block text-slate-500">Unidades totales</span>
                  <strong className="text-sm font-bold text-slate-900">
                    {boxToCancel.items.reduce((acc, it) => acc + (Number(it.cantidadEsperada) || 0), 0)}
                  </strong>
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">
              Se quitará de las operaciones pendientes y quedará registrada en el historial.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <Button
                variant="secondary"
                disabled={cancelLoading}
                onClick={() => setBoxToCancel(null)}
              >
                Volver
              </Button>
              <Button
                variant="danger"
                loading={cancelLoading}
                disabled={cancelLoading}
                icon={<Ban className="w-4 h-4" />}
                onClick={async () => {
                  if (cancelInFlight.current || !boxToCancel) return;
                  cancelInFlight.current = true;
                  setCancelLoading(true);
                  try {
                    await onTransitionBox(boxToCancel.id, 'cancelada', 'Cancelada desde logística');
                    showToast(`Caja ${boxToCancel.codigo} cancelada`, 'info');
                    setBoxToCancel(null);
                  } catch (err: any) {
                    showToast(err.message || 'No se pudo cancelar la caja', 'error');
                  } finally {
                    cancelInFlight.current = false;
                    setCancelLoading(false);
                  }
                }}
              >
                Cancelar caja
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={scannerOpen} onClose={() => setScannerOpen(false)} title="Escanear Código QR de Caja" maxWidth="sm">
        <div className="flex flex-col gap-3 items-center">
          {scannerError ? (
            <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3 text-center">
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
