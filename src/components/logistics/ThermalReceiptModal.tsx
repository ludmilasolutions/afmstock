import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Modal } from '@/components/common/Modal';
import { Button } from '@/components/common/Button';
import { CajaLogistica } from '@/types/logistics';
import { formatDate } from '@/utils/formatters';
import { Printer } from 'lucide-react';

interface ThermalReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  box: CajaLogistica | null;
  onPrintRequested?: (boxId: string, version: number) => Promise<void>;
}

export const ThermalReceiptModal: React.FC<ThermalReceiptModalProps> = ({
  isOpen,
  onClose,
  box,
  onPrintRequested,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [paperWidth, setPaperWidth] = useState<'80mm' | '58mm'>('80mm');

  const qrUrl = box
    ? `${typeof window !== 'undefined' ? window.location.origin : 'https://afmstockcarnevale.netlify.app'}/?caja=${encodeURIComponent(box.codigo)}`
    : '';

  useEffect(() => {
    if (!box || !isOpen) return;
    QRCode.toDataURL(qrUrl, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#000000', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [box, isOpen, qrUrl]);

  if (!box) return null;

  const totalUnits = box.items.reduce((acc, i) => acc + (i.cantidadEsperada || 0), 0);
  const isPending = box.estado !== 'recibida_completa' && box.estado !== 'cancelada';
  const changedAfterPrint =
    box.ultimaVersionImpresa !== undefined && box.ultimaVersionImpresa < (box.version || 1);

  const handlePrint = async () => {
    if (onPrintRequested) {
      onPrintRequested(box.id, box.version || 1).catch(() => {});
    }
    const win = window.open('', '_blank', 'width=420,height=700');
    if (!win) {
      window.print();
      return;
    }

    const itemsRows = box.items
      .map(
        (it) =>
          `<tr><td style="padding:3px 0;word-break:break-word;">${it.productoNombre}${it.productoMarca ? `<br/><span style="font-size:10px;font-weight:bold;">[${it.productoMarca}]</span>` : ''}</td><td style="padding:3px 0 3px 6px;text-align:right;font-weight:bold;white-space:nowrap;">${it.cantidadEsperada}</td></tr>`
      )
      .join('');

    win.document.write(`<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Comprobante ${box.codigo}</title>
<style>
  @page { size: ${paperWidth} auto; margin: 2mm; }
  body { font-family: monospace; color: #000; background: #fff; width: ${paperWidth === '80mm' ? '72mm' : '50mm'}; margin: 0 auto; font-size: 12px; }
  .center { text-align: center; }
  .line { border-top: 1px dashed #000; margin: 6px 0; }
  .code { font-size: 22px; font-weight: bold; letter-spacing: 1px; margin: 4px 0; }
  .badge { border: 1px solid #000; padding: 3px 4px; font-weight: bold; font-size: 11px; margin: 6px 0; display: inline-block; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  th { text-align: left; border-bottom: 1px solid #000; padding-bottom: 2px; }
</style>
</head>
<body>
  <div class="center">
    <div style="font-weight:bold;font-size:14px;">FERRETERIA CARNEVALE</div>
    <div style="font-size:11px;">AFM STOCK — DEPOSITO</div>
    <div class="code">${box.codigo}</div>
    <div>Fecha: ${formatDate(box.fechaCreacion)} · v${box.version || 1}</div>
    ${isPending ? '<div class="badge">PENDIENTE DE INGRESO A DEPOSITO</div>' : `<div class="badge">ESTADO: ${box.estado.toUpperCase()}</div>`}
  </div>
  <div class="line"></div>
  <table>
    <thead><tr><th>Producto</th><th style="text-align:right;">Cant.</th></tr></thead>
    <tbody>${itemsRows}</tbody>
  </table>
  <div class="line"></div>
  <div><strong>Articulos distintos:</strong> ${box.items.length}</div>
  <div><strong>Total unidades:</strong> ${totalUnits}</div>
  ${box.observaciones ? `<div style="margin-top:4px;"><strong>Obs:</strong> ${box.observaciones}</div>` : ''}
  <div class="line"></div>
  <div class="center">
    ${qrDataUrl ? `<img src="${qrDataUrl}" style="width:150px;height:150px;" alt="QR ${box.codigo}" />` : ''}
    <div style="font-size:11px;font-weight:bold;">Codigo manual: ${box.codigo}</div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Comprobante Térmico — ${box.codigo}`} maxWidth="sm">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-indigo-50 p-2.5 text-sm">
          <span className="font-semibold text-indigo-950">Ancho de rollo</span>
          <div className="flex gap-1.5">
            {(['80mm', '58mm'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPaperWidth(w)}
                aria-pressed={paperWidth === w}
                className={`px-3 min-h-11 text-sm rounded-xl font-bold cursor-pointer ${
                  paperWidth === w ? 'bg-indigo-600 text-white shadow-sm' : 'bg-white text-slate-700 hover:text-indigo-700'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        {changedAfterPrint && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
            El contenido cambió desde la última impresión (v{box.ultimaVersionImpresa} → v{box.version}). Conviene reimprimir.
          </div>
        )}

        {/* Vista previa monocromática fiel al ticket térmico */}
        <div className="bg-white border-2 border-dashed border-slate-300 rounded-xl p-4 font-mono text-xs text-black mx-auto w-full max-w-[290px] [overflow-wrap:anywhere]">
          <div className="text-center">
            <div className="font-bold text-sm">FERRETERIA CARNEVALE</div>
            <div className="text-[11px]">AFM STOCK — DEPOSITO</div>
            <div className="text-xl font-black tracking-wider my-1">{box.codigo}</div>
            <div className="text-[11px]">
              {formatDate(box.fechaCreacion)} · v{box.version || 1}
            </div>
            {isPending && (
              <div className="border border-black px-2 py-0.5 font-bold text-[10px] inline-block mt-1.5">
                PENDIENTE DE INGRESO A DEPOSITO
              </div>
            )}
          </div>

          <hr className="border-dashed border-black my-2.5" />

          <div className="flex flex-col gap-1">
            {box.items.map((it) => (
              <div key={it.productoId} className="flex justify-between gap-2 text-[11px]">
                <span className="break-words">
                  {it.productoNombre}
                  {it.productoMarca && <strong className="ml-1">[{it.productoMarca}]</strong>}
                </span>
                <strong className="flex-shrink-0">{it.cantidadEsperada}</strong>
              </div>
            ))}
          </div>

          <hr className="border-dashed border-black my-2.5" />

          <div className="text-[11px]">
            <div>Artículos distintos: <strong>{box.items.length}</strong></div>
            <div>Total unidades: <strong>{totalUnits}</strong></div>
            {box.observaciones && <div className="mt-1">Obs: {box.observaciones}</div>}
          </div>

          <hr className="border-dashed border-black my-2.5" />

          <div className="flex flex-col items-center gap-1">
            {qrDataUrl && <img src={qrDataUrl} alt={`QR ${box.codigo}`} className="w-36 h-36" />}
            <div className="font-bold text-[11px]">Código manual: {box.codigo}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:items-center sm:justify-end gap-2 pt-3 border-t border-slate-100">
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
          <Button onClick={handlePrint} icon={<Printer className="w-4 h-4" />}>
            {box.ultimaVersionImpresa ? 'Reimprimir' : 'Imprimir Comprobante'}
          </Button>
        </div>
      </div>
    </Modal>
  );
};
