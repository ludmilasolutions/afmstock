import React from 'react';
import { NavSection } from './Sidebar';
import { Home, PackagePlus, Truck, ArrowUpCircle, Grid } from 'lucide-react';

interface MobileNavProps {
  activeSection: NavSection;
  activeQuickAction?: 'prepare' | 'receive' | 'withdraw' | null;
  onNavigate: (section: NavSection) => void;
  onQuickPrepare?: () => void;
  onQuickReceive?: () => void;
  onQuickWithdraw?: () => void;
  pendingBoxesCount?: number;
  alertsCount?: number;
  lowStockCount?: number;
  draftsCount?: number;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  activeSection,
  activeQuickAction = null,
  onNavigate,
  onQuickPrepare,
  onQuickReceive,
  onQuickWithdraw,
  pendingBoxesCount = 0,
  alertsCount = 0,
}) => {
  const isPrepareActive = activeQuickAction === 'prepare';
  const isWithdrawActive = activeQuickAction === 'withdraw';
  const isReceiveActive = activeQuickAction === 'receive' || (activeSection === 'logistica' && !isPrepareActive && !isWithdrawActive);
  const isMoreActive = !isPrepareActive && !isWithdrawActive && activeSection !== 'inicio' && activeSection !== 'logistica';

  return (
    <nav aria-label="Navegación móvil" className="afm-mobile-nav md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 z-40 flex items-center justify-around py-1.5 px-2 shadow-lg">
      <button
        onClick={() => onNavigate('inicio')}
        aria-label="Ir a Inicio"
        className={`flex flex-col items-center justify-center flex-1 py-1 rounded-xl cursor-pointer ${
          !isPrepareActive && !isWithdrawActive && activeSection === 'inicio' ? 'text-indigo-600 font-bold' : 'text-slate-500'
        }`}
      >
        <Home className="w-5 h-5" />
        <span className="text-[10px] mt-1 font-medium">Inicio</span>
      </button>

      <button
        onClick={() => (onQuickPrepare ? onQuickPrepare() : onNavigate('logistica'))}
        aria-label="Preparar caja"
        className={`flex flex-col items-center justify-center flex-1 py-1 rounded-xl cursor-pointer ${
          isPrepareActive ? 'text-indigo-600 font-bold' : 'text-slate-500 hover:text-indigo-600'
        }`}
      >
        <PackagePlus className="w-5 h-5" />
        <span className="text-[10px] mt-1 font-medium">Preparar</span>
      </button>

      <button
        onClick={() => (onQuickReceive ? onQuickReceive() : onNavigate('logistica'))}
        aria-label="Recibir mercadería"
        className={`relative flex flex-col items-center justify-center flex-1 py-1 rounded-xl cursor-pointer ${
          isReceiveActive ? 'text-indigo-600 font-bold' : 'text-slate-500'
        }`}
      >
        <div className="relative">
          <Truck className="w-5 h-5" />
          {pendingBoxesCount > 0 && (
            <span className="absolute -top-1 -right-2.5 bg-emerald-600 text-white font-mono font-bold text-[9px] min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center">
              {pendingBoxesCount}
            </span>
          )}
        </div>
        <span className="text-[10px] mt-1 font-medium">Recibir</span>
      </button>

      <button
        onClick={() => (onQuickWithdraw ? onQuickWithdraw() : onNavigate('logistica'))}
        aria-label="Retirar mercadería"
        className={`flex flex-col items-center justify-center flex-1 py-1 rounded-xl cursor-pointer ${
          isWithdrawActive ? 'text-rose-600 font-bold' : 'text-slate-500 hover:text-rose-600'
        }`}
      >
        <ArrowUpCircle className="w-5 h-5" />
        <span className="text-[10px] mt-1 font-medium">Retirar</span>
      </button>

      <button
        onClick={() => onNavigate('mas')}
        aria-label="Más herramientas"
        className={`relative flex flex-col items-center justify-center flex-1 py-1 rounded-xl cursor-pointer ${
          isMoreActive ? 'text-indigo-600 font-bold' : 'text-slate-500'
        }`}
      >
        <div className="relative">
          <Grid className="w-5 h-5" />
          {alertsCount > 0 && (
            <span className="absolute -top-1 -right-2.5 bg-rose-500 text-white font-mono font-bold text-[9px] min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center">
              {alertsCount > 99 ? '99+' : alertsCount}
            </span>
          )}
        </div>
        <span className="text-[10px] mt-1 font-medium">Más</span>
      </button>
    </nav>
  );
};
