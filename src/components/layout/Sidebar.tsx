import React from 'react';
import {
  Package,
  LayoutDashboard,
  Boxes,
  ArrowLeftRight,
  StickyNote,
  HelpCircle,
  GitMerge,
  Truck,
  MapPin,
  ClipboardCheck,
  Bell,
  ShieldCheck,
  BarChart3,
} from 'lucide-react';

export type NavSection =
  | 'inicio'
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
  lowStockCount?: number;
  draftsCount?: number;
  alertsCount?: number;
}

interface NavGroup {
  title: string;
  items: {
    id: NavSection;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeColor?: string;
  }[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onNavigate,
  lowStockCount = 0,
  draftsCount = 0,
  alertsCount = 0,
}) => {
  const groups: NavGroup[] = [
    {
      title: 'Principal',
      items: [
        { id: 'inicio', label: 'Centro de Operaciones', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'logistica', label: 'Logística y Cajas', icon: <Truck className="w-4 h-4" /> },
      ],
    },
    {
      title: 'Inventario',
      items: [
        {
          id: 'productos',
          label: 'Productos / Stock',
          icon: <Boxes className="w-4 h-4" />,
          badge: lowStockCount > 0 ? lowStockCount : undefined,
          badgeColor: 'bg-amber-400 text-slate-950 font-black',
        },
        { id: 'sectores', label: 'Sectores (3)', icon: <MapPin className="w-4 h-4" /> },
        { id: 'duplicados', label: 'Duplicados', icon: <GitMerge className="w-4 h-4" /> },
        { id: 'calidad', label: 'Calidad de datos', icon: <ShieldCheck className="w-4 h-4" /> },
      ],
    },
    {
      title: 'Control de Stock',
      items: [
        { id: 'movimientos', label: 'Movimientos', icon: <ArrowLeftRight className="w-4 h-4" /> },
        { id: 'conteos', label: 'Conteo y Conciliación', icon: <ClipboardCheck className="w-4 h-4" /> },
        {
          id: 'alertas',
          label: 'Alertas',
          icon: <Bell className="w-4 h-4" />,
          badge: alertsCount > 0 ? alertsCount : undefined,
          badgeColor: 'bg-rose-500 text-white font-black',
        },
        { id: 'estadisticas', label: 'Estadísticas', icon: <BarChart3 className="w-4 h-4" /> },
      ],
    },
    {
      title: 'Más',
      items: [
        {
          id: 'notas',
          label: 'Notas Rápidas',
          icon: <StickyNote className="w-4 h-4" />,
          badge: draftsCount > 0 ? draftsCount : undefined,
          badgeColor: 'bg-indigo-400 text-slate-950 font-black',
        },
        { id: 'ayuda', label: 'Ayuda y guía', icon: <HelpCircle className="w-4 h-4" /> },
      ],
    },
  ];

  return (
    <aside className="hidden md:flex flex-col w-64 bg-slate-950 text-white min-h-screen p-4 flex-shrink-0 select-none border-r border-slate-900">
      {/* Brand */}
      <div className="flex items-center gap-3 px-2 py-2.5 mb-4">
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

      {/* Navegación agrupada */}
      <nav className="flex flex-col gap-4 flex-1 overflow-y-auto pr-1">
        {groups.map((group) => (
          <div key={group.title} className="flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-3 mb-0.5">
              {group.title}
            </span>
            {group.items.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onNavigate(item.id)}
                  className={`flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                      : 'text-slate-400 hover:text-white hover:bg-slate-900/80'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono shrink-0 ${item.badgeColor}`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer del sidebar */}
      <div className="pt-3 mt-3 border-t border-slate-900 flex items-center justify-between px-2 text-[11px] text-slate-400">
        <span className="font-semibold text-slate-400">AFM STOCK 3.0</span>
        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-950 text-indigo-300 border border-indigo-800/60">
          SPARK
        </span>
      </div>
    </aside>
  );
};
