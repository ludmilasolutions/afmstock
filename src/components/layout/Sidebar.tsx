import React from 'react';
import {
  Package,
  Home,
  PackagePlus,
  Truck,
  ArrowUpCircle,
  Boxes,
  ArrowLeftRight,
  Grid,
  HelpCircle,
} from 'lucide-react';

export type NavSection =
  | 'inicio'
  | 'mas'
  | 'productos'
  | 'sectores'
  | 'duplicados'
  | 'calidad'
  | 'logistica'
  | 'movimientos'
  | 'conteos'
  | 'alertas'
  | 'estadisticas'
  | 'notas'
  | 'ayuda';

interface SidebarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onQuickPrepare?: () => void;
  onQuickReceive?: () => void;
  onQuickWithdraw?: () => void;
  pendingBoxesCount?: number;
  alertsCount?: number;
  lowStockCount?: number;
  draftsCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onNavigate,
  onQuickPrepare,
  onQuickReceive,
  onQuickWithdraw,
  pendingBoxesCount = 0,
  alertsCount = 0,
  lowStockCount = 0,
}) => {
  const isMoreActive =
    activeSection !== 'inicio' &&
    activeSection !== 'logistica' &&
    activeSection !== 'productos' &&
    activeSection !== 'movimientos';

  return (
    <aside className="hidden md:flex flex-col w-60 bg-slate-950 text-white min-h-screen p-4 flex-shrink-0 select-none border-r border-slate-900">
      {/* Brand */}
      <div className="flex items-center gap-3 px-2 py-2.5 mb-6">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30">
          <Package className="w-5 h-5" />
        </div>
        <div>
          <h2 className="font-extrabold text-base tracking-tight leading-none text-white">AFM STOCK</h2>
          <span className="text-[10px] text-indigo-400 font-bold tracking-wider uppercase mt-1 block">
            Ferretería Carnevale
          </span>
        </div>
      </div>

      {/* 5 Accesos Principales */}
      <nav className="flex flex-col gap-1.5 flex-1">
        <button
          onClick={() => onNavigate('inicio')}
          className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
            activeSection === 'inicio'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'text-slate-300 hover:text-white hover:bg-slate-900'
          }`}
        >
          <Home className="w-4 h-4" />
          <span>Inicio</span>
        </button>

        <button
          onClick={() => (onQuickPrepare ? onQuickPrepare() : onNavigate('logistica'))}
          className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-900 transition-all cursor-pointer"
        >
          <PackagePlus className="w-4 h-4 text-indigo-400" />
          <span>Preparar</span>
        </button>

        <button
          onClick={() => (onQuickReceive ? onQuickReceive() : onNavigate('logistica'))}
          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
            activeSection === 'logistica'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'text-slate-300 hover:text-white hover:bg-slate-900'
          }`}
        >
          <span className="flex items-center gap-3">
            <Truck className="w-4 h-4 text-emerald-400" />
            <span>Recibir</span>
          </span>
          {pendingBoxesCount > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-mono bg-emerald-400 text-slate-950 font-black">
              {pendingBoxesCount}
            </span>
          )}
        </button>

        <button
          onClick={() => (onQuickWithdraw ? onQuickWithdraw() : onNavigate('logistica'))}
          className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-900 transition-all cursor-pointer"
        >
          <ArrowUpCircle className="w-4 h-4 text-rose-400" />
          <span>Retirar</span>
        </button>

        <div className="my-1.5 border-t border-slate-900" />

        <button
          onClick={() => onNavigate('productos')}
          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
            activeSection === 'productos'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'text-slate-300 hover:text-white hover:bg-slate-900'
          }`}
        >
          <span className="flex items-center gap-3">
            <Boxes className="w-4 h-4 text-amber-400" />
            <span>Inventario</span>
          </span>
          {lowStockCount > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-mono bg-amber-400 text-slate-950 font-black">
              {lowStockCount}
            </span>
          )}
        </button>

        <button
          onClick={() => onNavigate('movimientos')}
          className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
            activeSection === 'movimientos'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'text-slate-300 hover:text-white hover:bg-slate-900'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4 text-sky-400" />
          <span>Movimientos</span>
        </button>

        <button
          onClick={() => onNavigate('mas')}
          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
            isMoreActive
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'text-slate-300 hover:text-white hover:bg-slate-900'
          }`}
        >
          <span className="flex items-center gap-3">
            <Grid className="w-4 h-4" />
            <span>Más</span>
          </span>
          {alertsCount > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full font-mono bg-rose-500 text-white font-black">
              {alertsCount}
            </span>
          )}
        </button>
      </nav>

      {/* Acceso discreto a Ayuda */}
      <button
        onClick={() => onNavigate('ayuda')}
        className="mt-4 flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-900 transition-all cursor-pointer"
      >
        <HelpCircle className="w-4 h-4" />
        <span>Ayuda y tutoriales</span>
      </button>

      {/* Footer del sidebar */}
      <div className="pt-3 mt-2 border-t border-slate-900 flex items-center justify-between px-2 text-[11px] text-slate-400">
        <span className="font-semibold text-slate-400">AFM STOCK v4.0.0</span>
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-950 text-emerald-300 border border-emerald-800/60">
          SUPABASE
        </span>
      </div>
    </aside>
  );
};
