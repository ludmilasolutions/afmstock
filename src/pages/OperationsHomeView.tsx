import React, { useEffect, useState } from 'react';
import {
  Package,
  Truck,
  ClipboardCheck,
  Bell,
  Search,
  AlertTriangle,
  ArrowRight,
  Wifi,
  WifiOff,
  BarChart3,
  MapPin,
} from 'lucide-react';
import type { Producto } from '../types/product';
import type { CajaLogistica } from '../types/logistics';
import type { ConteoFisico, OperationalAlert } from '../types/operations';

interface OperationsHomeViewProps {
  products: Producto[];
  boxes: CajaLogistica[];
  counts: ConteoFisico[];
  alerts: OperationalAlert[];
  onNavigate: (section: string) => void;
}

export const OperationsHomeView: React.FC<OperationsHomeViewProps> = ({
  products,
  boxes,
  counts,
  alerts,
  onNavigate,
}) => {
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const activeProducts = products.filter((p) => !p.archivado && !p.unificadoEnId);
  const pendingBoxes = boxes.filter((b) => b.estado !== 'recibida_completa' && b.estado !== 'cancelada');
  const activeCounts = counts.filter((c) => c.estado === 'en_curso' || c.estado === 'finalizado');
  const highAlerts = alerts.filter((a) => a.severidad === 'alta');

  return (
    <div className="space-y-6">
      {/* Encabezado y estado de conexión */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Centro de Operaciones</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Ferretería Carnevale · Control diario del depósito ({activeProducts.length} productos activos)
          </p>
        </div>
        <div
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border self-start sm:self-auto ${
            isOnline
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-amber-50 text-amber-800 border-amber-300'
          }`}
        >
          {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          {isOnline ? 'Conectado' : 'Sin conexión (solo lectura)'}
        </div>
      </div>

      {/* Acciones rápidas prioritarias (optimizadas para celular) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          onClick={() => onNavigate('products')}
          className="p-4 rounded-2xl bg-indigo-600 text-white text-left hover:bg-indigo-700 transition-all shadow-sm active:scale-[0.99]"
        >
          <Search className="w-6 h-6 mb-2 opacity-90" />
          <p className="font-bold text-sm sm:text-base">Buscar producto</p>
          <p className="text-xs text-indigo-100 mt-0.5">Consultar stock y ubicación</p>
        </button>

        <button
          onClick={() => onNavigate('logistics')}
          className="p-4 rounded-2xl bg-white border border-slate-200 text-left hover:border-indigo-400 transition-all shadow-sm active:scale-[0.99]"
        >
          <Truck className="w-6 h-6 mb-2 text-indigo-600" />
          <p className="font-bold text-sm sm:text-base text-slate-900">Cajas y Retiros</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {pendingBoxes.length} caja{pendingBoxes.length === 1 ? '' : 's'} pendiente{pendingBoxes.length === 1 ? '' : 's'}
          </p>
        </button>

        <button
          onClick={() => onNavigate('counts')}
          className="p-4 rounded-2xl bg-white border border-slate-200 text-left hover:border-indigo-400 transition-all shadow-sm active:scale-[0.99]"
        >
          <ClipboardCheck className="w-6 h-6 mb-2 text-emerald-600" />
          <p className="font-bold text-sm sm:text-base text-slate-900">Conteo físico</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeCounts.length > 0 ? `${activeCounts.length} en curso` : 'Iniciar control'}
          </p>
        </button>

        <button
          onClick={() => onNavigate('alerts')}
          className="p-4 rounded-2xl bg-white border border-slate-200 text-left hover:border-rose-400 transition-all shadow-sm active:scale-[0.99]"
        >
          <Bell className={`w-6 h-6 mb-2 ${highAlerts.length > 0 ? 'text-rose-600' : 'text-slate-500'}`} />
          <p className="font-bold text-sm sm:text-base text-slate-900">Alertas</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {alerts.length} activa{alerts.length === 1 ? '' : 's'} ({highAlerts.length} alta)
          </p>
        </button>
      </div>

      {/* Tareas que requieren atención hoy */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            Requiere atención ahora
          </h2>
          {alerts.length > 0 && (
            <button
              onClick={() => onNavigate('alerts')}
              className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1"
            >
              Ver todas ({alerts.length}) <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {alerts.length === 0 ? (
          <p className="text-sm text-slate-500 py-2">
            No hay tareas urgentes pendientes. El depósito está al día.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {alerts.slice(0, 5).map((a) => (
              <div key={a.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">{a.titulo}</p>
                  <p className="text-xs text-slate-500 truncate">{a.detalle}</p>
                </div>
                <button
                  onClick={() => onNavigate(a.targetSection)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-xs font-semibold text-slate-700 shrink-0"
                >
                  Ir
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Accesos secundarios rápidos */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          onClick={() => onNavigate('sectors')}
          className="flex items-center justify-between p-4 rounded-2xl bg-white border border-slate-200 hover:border-slate-300"
        >
          <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
            <MapPin className="w-4 h-4 text-indigo-600" />
            Sectores del depósito
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigate('stats')}
          className="flex items-center justify-between p-4 rounded-2xl bg-white border border-slate-200 hover:border-slate-300"
        >
          <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
            <BarChart3 className="w-4 h-4 text-indigo-600" />
            Estadísticas y CSV
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigate('quality')}
          className="flex items-center justify-between p-4 rounded-2xl bg-white border border-slate-200 hover:border-slate-300"
        >
          <span className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
            <Package className="w-4 h-4 text-indigo-600" />
            Calidad del inventario
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>
    </div>
  );
};
