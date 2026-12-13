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
  ArrowUpCircle,
  GraduationCap,
  FlaskConical,
  Sparkles,
} from 'lucide-react';
import type { Producto } from '../types/product';
import type { CajaLogistica } from '../types/logistics';
import type { ConteoFisico, OperationalAlert } from '../types/operations';

const WELCOME_SEEN_KEY = 'afm_welcome_seen_v1';

interface OperationsHomeViewProps {
  products: Producto[];
  boxes: CajaLogistica[];
  counts: ConteoFisico[];
  alerts: OperationalAlert[];
  onNavigate: (section: string) => void;
  onOpenLearning?: () => void;
  onOpenPractice?: () => void;
}

export const OperationsHomeView: React.FC<OperationsHomeViewProps> = ({
  products,
  boxes,
  counts,
  alerts,
  onNavigate,
  onOpenLearning,
  onOpenPractice,
}) => {
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [showWelcome, setShowWelcome] = useState(() => {
    try {
      return !localStorage.getItem(WELCOME_SEEN_KEY);
    } catch {
      return false;
    }
  });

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

  const dismissWelcome = () => {
    setShowWelcome(false);
    try {
      localStorage.setItem(WELCOME_SEEN_KEY, '1');
    } catch {
      // ignore
    }
  };

  const activeProducts = products.filter((p) => !p.archivado && !p.unificadoEnId);
  const pendingBoxes = boxes.filter((b) => b.estado !== 'recibida_completa' && b.estado !== 'cancelada');
  const activeCounts = counts.filter((c) => c.estado === 'en_curso' || c.estado === 'finalizado');

  return (
    <div className="space-y-6">
      {/* Bienvenida breve en primer uso por dispositivo (no invasiva) */}
      {showWelcome && (
        <div className="bg-indigo-600 text-white rounded-3xl p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-200">
              <Sparkles className="w-3.5 h-3.5" /> Primeros pasos
            </p>
            <h2 className="text-lg font-extrabold">
              ¡Bienvenido a AFM STOCK! Aprendé a ingresar y retirar mercadería en pocos minutos
            </h2>
            <p className="text-xs sm:text-sm text-indigo-100">
              Podés hacer tutoriales interactivos o practicar sin riesgo en el Modo Práctica.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                dismissWelcome();
                onOpenLearning?.();
              }}
              className="px-4 py-2 rounded-xl bg-white text-indigo-700 text-xs sm:text-sm font-bold hover:bg-indigo-50 cursor-pointer"
            >
              Aprender ahora
            </button>
            <button
              onClick={dismissWelcome}
              className="px-3 py-2 rounded-xl bg-indigo-500/60 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold cursor-pointer"
            >
              Ir al sistema
            </button>
          </div>
        </div>
      )}

      {/* Encabezado y estado de conexión */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Centro de Operaciones</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Ferretería Carnevale · {activeProducts.length} productos activos en el depósito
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

      {/* 4 Acciones Principales Simplificadas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          onClick={() => onNavigate('logistics')}
          className="p-4 rounded-2xl bg-white border border-slate-200 text-left hover:border-indigo-400 transition-all shadow-sm active:scale-[0.99] cursor-pointer"
        >
          <Package className="w-6 h-6 mb-2 text-indigo-600" />
          <p className="font-bold text-base text-slate-900">Preparar mercadería</p>
          <p className="text-xs text-slate-500 mt-1">
            Usá esta opción cuando la mercadería todavía está en la ferretería. No suma stock.
          </p>
        </button>

        <button
          onClick={() => onNavigate('logistics')}
          className="p-4 rounded-2xl bg-white border border-slate-200 text-left hover:border-emerald-400 transition-all shadow-sm active:scale-[0.99] cursor-pointer"
        >
          <Truck className="w-6 h-6 mb-2 text-emerald-600" />
          <p className="font-bold text-base text-slate-900">Recibir mercadería</p>
          <p className="text-xs text-slate-500 mt-1">
            {pendingBoxes.length} caja{pendingBoxes.length === 1 ? '' : 's'} pendiente{pendingBoxes.length === 1 ? '' : 's'}. Confirmá lo que llegó al depósito.
          </p>
        </button>

        <button
          onClick={() => onNavigate('logistics')}
          className="p-4 rounded-2xl bg-white border border-slate-200 text-left hover:border-rose-400 transition-all shadow-sm active:scale-[0.99] cursor-pointer"
        >
          <ArrowUpCircle className="w-6 h-6 mb-2 text-rose-600" />
          <p className="font-bold text-base text-slate-900">Retirar mercadería</p>
          <p className="text-xs text-slate-500 mt-1">
            Registrá retiros de uno o varios productos que sacás físicamente del depósito.
          </p>
        </button>

        <button
          onClick={() => onNavigate('products')}
          className="p-4 rounded-2xl bg-indigo-600 text-white text-left hover:bg-indigo-700 transition-all shadow-sm active:scale-[0.99] cursor-pointer"
        >
          <Search className="w-6 h-6 mb-2 opacity-90" />
          <p className="font-bold text-base">Buscar producto</p>
          <p className="text-xs text-indigo-100 mt-1">
            Consultá stock, marca y ubicación escribiendo nombre, medida o marca.
          </p>
        </button>
      </div>

      {/* Acceso destacado al aprendizaje interactivo y Modo Práctica */}
      <div className="bg-gradient-to-r from-amber-50 to-indigo-50 rounded-2xl border border-indigo-200/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white border border-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-900">¿No sabés cómo hacerlo? Aprendé paso a paso</p>
            <p className="text-xs text-slate-600">
              10 tutoriales cortos en español y un Modo Práctica seguro que no toca el stock real.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onOpenPractice && (
            <button
              onClick={onOpenPractice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Modo Práctica
            </button>
          )}
          <button
            onClick={() => (onOpenLearning ? onOpenLearning() : onNavigate('help'))}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
          >
            Ver tutoriales
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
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

      {/* Herramientas avanzadas compactas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          onClick={() => onNavigate('counts')}
          className="flex items-center justify-between p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 cursor-pointer"
        >
          <span className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800">
            <ClipboardCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            Conteos {activeCounts.length > 0 ? `(${activeCounts.length})` : ''}
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigate('sectors')}
          className="flex items-center justify-between p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 cursor-pointer"
        >
          <span className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800">
            <MapPin className="w-4 h-4 text-indigo-600 shrink-0" />
            Sectores (3)
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigate('alerts')}
          className="flex items-center justify-between p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 cursor-pointer"
        >
          <span className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800">
            <Bell className="w-4 h-4 text-rose-600 shrink-0" />
            Alertas ({alerts.length})
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>

        <button
          onClick={() => onNavigate('stats')}
          className="flex items-center justify-between p-3.5 rounded-2xl bg-white border border-slate-200 hover:border-slate-300 cursor-pointer"
        >
          <span className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-800">
            <BarChart3 className="w-4 h-4 text-indigo-600 shrink-0" />
            Estadísticas
          </span>
          <ArrowRight className="w-4 h-4 text-slate-400" />
        </button>
      </div>
    </div>
  );
};
