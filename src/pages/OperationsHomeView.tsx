import React, { useEffect, useMemo, useState } from 'react';
import {
  Package,
  Truck,
  Search,
  AlertTriangle,
  ArrowRight,
  Wifi,
  WifiOff,
  ArrowUpCircle,
  ArrowDownCircle,
  GraduationCap,
  FlaskConical,
  Sparkles,
  X,
} from 'lucide-react';
import type { Producto } from '../types/product';
import type { CajaLogistica } from '../types/logistics';
import type { DepositoConfig, OperationalAlert } from '../types/operations';
import { SearchEngine } from '@/search/searchEngine';
import { formatBrandLabel } from '@/utils/brand';

const WELCOME_SEEN_KEY = 'afm_welcome_seen_v1';

interface OperationsHomeViewProps {
  products: Producto[];
  boxes: CajaLogistica[];
  alerts: OperationalAlert[];
  config?: DepositoConfig;
  onNavigate: (section: string) => void;
  onQuickPrepare: () => void;
  onQuickReceive: () => void;
  onQuickWithdraw: () => void;
  onQuickStockEntry: () => void;
  onViewProduct: (product: Producto) => void;
  onOpenLearning?: () => void;
  onOpenPractice?: () => void;
}

export const OperationsHomeView: React.FC<OperationsHomeViewProps> = ({
  products,
  boxes,
  alerts,
  config,
  onNavigate,
  onQuickPrepare,
  onQuickReceive,
  onQuickWithdraw,
  onQuickStockEntry,
  onViewProduct,
  onOpenLearning,
  onOpenPractice,
}) => {
  const [search, setSearch] = useState('');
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

  const activeProducts = useMemo(
    () => products.filter((p) => !p.archivado && !p.unificadoEnId),
    [products]
  );

  const searchResults = useMemo(() => {
    if (!search.trim()) return [];
    return SearchEngine.performLocalSearch(activeProducts, search, { limit: 8 });
  }, [activeProducts, search]);

  const pendingBoxes = useMemo(
    () => boxes.filter((b) => b.estado !== 'recibida_completa' && b.estado !== 'cancelada'),
    [boxes]
  );

  const urgentAlerts = useMemo(() => alerts.filter((a) => a.severidad === 'alta').slice(0, 3), [alerts]);

  const getSectorName = (sectorId?: string) => {
    if (!sectorId) return null;
    return config?.sectores.find((s) => s.id === sectorId)?.nombre || sectorId;
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Bienvenida breve en primer uso por dispositivo */}
      {showWelcome && (
        <div className="bg-indigo-600 text-white rounded-3xl p-4 sm:p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-200">
              <Sparkles className="w-3.5 h-3.5" /> Bienvenido a AFM STOCK
            </p>
            <h2 className="text-base sm:text-lg font-extrabold">
              Aprendé a ingresar y retirar mercadería en pocos minutos
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => {
                dismissWelcome();
                onOpenLearning?.();
              }}
              className="px-4 py-2 rounded-xl bg-white text-indigo-700 text-xs font-bold hover:bg-indigo-50 cursor-pointer"
            >
              Aprender ahora
            </button>
            <button
              onClick={dismissWelcome}
              className="px-3 py-2 rounded-xl bg-indigo-500/60 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
            >
              Ir al sistema
            </button>
          </div>
        </div>
      )}

      {/* Buscador principal protagonista */}
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="home-quick-search" className="text-sm font-bold text-slate-900">
            Consultar stock del depósito
          </label>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
              isOnline
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-300'
            }`}
          >
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {isOnline ? 'En línea' : 'Sin conexión'}
          </span>
        </div>

        <div className="relative">
          <Search className="w-5 h-5 text-indigo-500 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            id="home-quick-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar producto, marca o código..."
            className="w-full pl-12 pr-10 py-3.5 rounded-2xl border-2 border-indigo-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 text-base text-slate-900 placeholder:text-slate-400 outline-none transition-all"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Resultados dinámicos directos desde el inicio */}
        {search.trim() && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden bg-slate-50/40">
            {searchResults.length === 0 ? (
              <p className="p-4 text-sm text-slate-500 text-center">
                No encontramos productos para «{search}».
              </p>
            ) : (
              searchResults.map((p) => {
                const sectorName = getSectorName(p.sector);
                const stockStatus = SearchEngine.getStockStatus(p.cantidad, p.stockMinimo);
                return (
                  <button
                    key={p.id}
                    onClick={() => onViewProduct(p)}
                    className="w-full p-3.5 bg-white hover:bg-indigo-50/40 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {SearchEngine.highlightReact(p.nombre, search)}
                      </p>
                      <div className="flex items-center flex-wrap gap-1.5 text-xs mt-0.5">
                        {p.marca?.trim() ? (
                          <span className="font-semibold text-indigo-700">
                            {SearchEngine.highlightReact(formatBrandLabel(p.marca), search)}
                          </span>
                        ) : (
                          <span className="text-slate-400">Sin marca</span>
                        )}
                        {p.codigo && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono text-slate-500">{p.codigo}</span>
                          </>
                        )}
                        {sectorName && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span className="text-slate-600">{sectorName}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={`text-xl font-black font-mono ${stockStatus.colorClass}`}>
                        {p.cantidad ?? 0}
                      </span>
                      <p className="text-[10px] font-semibold text-slate-500">en stock</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Acción Principal de Gran Tamaño: Preparar Caja */}
      <button
        onClick={onQuickPrepare}
        className="w-full p-5 sm:p-6 rounded-3xl bg-indigo-600 hover:bg-indigo-700 text-white text-left shadow-md shadow-indigo-600/20 flex items-center justify-between gap-4 transition-all active:scale-[0.99] cursor-pointer"
      >
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <Package className="w-7 h-7 text-white" />
          </div>
          <div>
            <p className="text-lg sm:text-xl font-extrabold">Preparar caja</p>
            <p className="text-xs sm:text-sm text-indigo-100 mt-0.5">
              Prepará los productos que vas a llevar al depósito (no modifica el stock todavía).
            </p>
          </div>
        </div>
        <ArrowRight className="w-6 h-6 shrink-0 opacity-90" />
      </button>

      {/* 3 Acciones Secundarias Claras */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          onClick={onQuickReceive}
          className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 text-left shadow-xs transition-all cursor-pointer"
        >
          <Truck className="w-6 h-6 text-emerald-600 mb-2" />
          <p className="font-bold text-sm sm:text-base text-slate-900">Recibir mercadería</p>
          <p className="text-xs text-slate-500 mt-0.5">
            Confirmá cajas que llegaron al depósito para sumar stock.
          </p>
        </button>

        <button
          onClick={onQuickWithdraw}
          className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-rose-400 text-left shadow-xs transition-all cursor-pointer"
        >
          <ArrowUpCircle className="w-6 h-6 text-rose-600 mb-2" />
          <p className="font-bold text-sm sm:text-base text-slate-900">Retirar mercadería</p>
          <p className="text-xs text-slate-500 mt-0.5">
            Registrá uno o varios productos que sacás del depósito.
          </p>
        </button>

        <button
          onClick={onQuickStockEntry}
          className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-indigo-400 text-left shadow-xs transition-all cursor-pointer"
        >
          <ArrowDownCircle className="w-6 h-6 text-indigo-600 mb-2" />
          <p className="font-bold text-sm sm:text-base text-slate-900">Sumar stock ahora</p>
          <p className="text-xs text-slate-500 mt-0.5">
            Aumenta el stock inmediatamente. Solo para mercadería recibida fuera de una caja.
          </p>
        </button>
      </div>

      {/* Cajas pendientes (solo visible si hay cajas pendientes) */}
      {pendingBoxes.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-slate-900">
              {pendingBoxes.length} caja{pendingBoxes.length === 1 ? '' : 's'} pendiente{pendingBoxes.length === 1 ? '' : 's'} de recepción
            </p>
            <p className="text-xs text-slate-500">
              Última: {pendingBoxes[0].codigo} ({pendingBoxes[0].items.length} artículos)
            </p>
          </div>
          <button
            onClick={onQuickReceive}
            className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold shrink-0 cursor-pointer"
          >
            Ver cajas
          </button>
        </div>
      )}

      {/* Alertas urgentes (solo si existen alertas de alta prioridad) */}
      {urgentAlerts.length > 0 && (
        <div className="bg-rose-50/70 rounded-2xl border border-rose-200 p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-rose-800 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" /> Requiere atención
            </p>
            <button
              onClick={() => onNavigate('alerts')}
              className="text-xs font-semibold text-rose-700 hover:underline"
            >
              Ver todas
            </button>
          </div>
          {urgentAlerts.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 truncate">{a.titulo}</span>
              <button
                onClick={() => onNavigate(a.targetSection)}
                className="text-indigo-700 font-bold hover:underline shrink-0"
              >
                Abrir
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Acceso discreto a aprendizaje y Modo Práctica */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600">
        <button
          onClick={() => (onOpenLearning ? onOpenLearning() : onNavigate('help'))}
          className="inline-flex items-center gap-1.5 font-semibold text-indigo-700 hover:underline cursor-pointer"
        >
          <GraduationCap className="w-4 h-4" />
          ¿No sabés cómo hacerlo? Aprendé paso a paso
        </button>
        {onOpenPractice && (
          <button
            onClick={onOpenPractice}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold cursor-pointer"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Modo Práctica
          </button>
        )}
      </div>
    </div>
  );
};
