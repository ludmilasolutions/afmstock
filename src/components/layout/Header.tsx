import React from 'react';
import { useAuth } from '@/context/AuthContext';
import { IS_EMULATOR } from '@/services/firebase/config';
import { Package, LogOut, User, HelpCircle } from 'lucide-react';

interface HeaderProps {
  title: string;
  onOpenHelp?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ title, onOpenHelp }) => {
  const { user, logout } = useAuth();

  return (
    <header className="afm-topbar sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 md:px-8 py-3 flex items-center justify-between transition-all">
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0">
        <div className="hidden min-[390px]:flex md:hidden shrink-0 w-9 h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white items-center justify-center shadow-md shadow-indigo-600/30">
          <Package className="w-4 h-4" />
        </div>
        <h1 className="flex-1 min-w-0 leading-tight text-base lg:text-xl font-bold text-slate-900 tracking-tight">{title}</h1>
        {IS_EMULATOR && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
            Emulador Local
          </span>
        )}
      </div>

      <div className="flex items-center shrink-0 lg:gap-2">
        {onOpenHelp && (
          <button
            onClick={onOpenHelp}
            title="Ayuda y guía de uso"
            aria-label="Abrir ayuda y guía de uso"
            className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-colors cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        )}

        {user && (
          <div className="hidden lg:flex items-center gap-2 text-xs font-semibold text-slate-600 bg-white py-1.5 px-3.5 rounded-full border border-slate-200 shadow-2xs">
            <User className="w-3.5 h-3.5 text-slate-500" />
            <span className="max-w-[22vw] break-all">{user.email}</span>
          </div>
        )}

        <button
          onClick={logout}
          title={user?.email ? `Cerrar sesión de ${user.email}` : 'Cerrar sesión'}
          aria-label="Cerrar sesión"
          className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
