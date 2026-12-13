import React from 'react';
import { Package, LayoutDashboard, Boxes, ArrowLeftRight, StickyNote, HelpCircle, GitMerge, Truck } from 'lucide-react';

export type NavSection = 'inicio' | 'productos' | 'logistica' | 'movimientos' | 'notas' | 'duplicados' | 'ayuda';

interface SidebarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  lowStockCount?: number;
  draftsCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onNavigate,
  lowStockCount = 0,
  draftsCount = 0,
}) => {
  const navItems = [
    { id: 'inicio' as NavSection, label: 'Inicio', icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'productos' as NavSection,
      label: 'Inventario / Stock',
      icon: <Boxes className="w-4 h-4" />,
      badge: lowStockCount > 0 ? lowStockCount : undefined,
      badgeColor: 'bg-amber-400 text-slate-950 font-black',
    },
    { id: 'logistica' as NavSection, label: 'Logística', icon: <Truck className="w-4 h-4" /> },
    { id: 'movimientos' as NavSection, label: 'Movimientos', icon: <ArrowLeftRight className="w-4 h-4" /> },
    {
      id: 'notas' as NavSection,
      label: 'Notas Rápidas',
      icon: <StickyNote className="w-4 h-4" />,
      badge: draftsCount > 0 ? draftsCount : undefined,
      badgeColor: 'bg-indigo-400 text-slate-950 font-black',
    },
    {
      id: 'duplicados' as NavSection,
      label: 'Duplicados',
      icon: <GitMerge className="w-4 h-4" />,
    },
    {
      id: 'ayuda' as NavSection,
      label: 'Ayuda y guía',
      icon: <HelpCircle className="w-4 h-4" />,
    },
  ];

  return (
    <aside className="hidden md:flex flex-col w-64 bg-slate-950 text-white min-h-screen p-5 flex-shrink-0 select-none border-r border-slate-900">
      {/* Brand */}
      <div className="flex items-center gap-3 px-2 py-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-500 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30">
          <Package className="w-5 h-5" />
        </div>
        <div>
          <h2 className="font-extrabold text-base tracking-tight leading-none text-white">AFM STOCK</h2>
          <span className="text-[10px] text-indigo-400 font-bold tracking-wider uppercase mt-1 block">
            Ferretería & Depósito
          </span>
        </div>
      </div>

      {/* Navegación */}
      <nav className="flex flex-col gap-1.5 flex-1">
        <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-3 mb-1.5">
          Módulos
        </span>
        {navItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900/80'
              }`}
            >
              <div className="flex items-center gap-3">
                {item.icon}
                <span>{item.label}</span>
              </div>
              {item.badge !== undefined && (
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono ${item.badgeColor}`}>
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer del sidebar */}
      <div className="pt-4 border-t border-slate-900 flex items-center justify-between px-2 text-[11px] text-slate-400">
        <span className="font-semibold text-slate-400">AFM STOCK 2.0</span>
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-950 text-indigo-300 border border-indigo-800/60">
          PROD
        </span>
      </div>
    </aside>
  );
};
