import React from 'react';
import {
  Boxes,
  ArrowLeftRight,
  MapPin,
  ClipboardCheck,
  GitMerge,
  ShieldCheck,
  Bell,
  BarChart3,
  StickyNote,
  HelpCircle,
  FlaskConical,
  Truck,
  ArrowRight,
} from 'lucide-react';
import type { NavSection } from '@/components/layout/Sidebar';

interface MoreMenuViewProps {
  onNavigate: (section: NavSection) => void;
  onOpenPractice: () => void;
  lowStockCount?: number;
  alertsCount?: number;
  draftsCount?: number;
}

export const MoreMenuView: React.FC<MoreMenuViewProps> = ({
  onNavigate,
  onOpenPractice,
  lowStockCount = 0,
  alertsCount = 0,
  draftsCount = 0,
}) => {
  const sections: {
    group: string;
    items: { id: NavSection; label: string; desc: string; icon: React.ReactNode; badge?: number }[];
  }[] = [
    {
      group: 'Inventario y Catálogo',
      items: [
        { id: 'productos', label: 'Inventario completo', desc: 'Todos los productos, filtros por marca y exportación CSV', icon: <Boxes className="w-5 h-5 text-indigo-600" />, badge: lowStockCount || undefined },
        { id: 'sectores', label: 'Sectores (3)', desc: 'Ubicación física en Sector 1, 2 y 3', icon: <MapPin className="w-5 h-5 text-indigo-600" /> },
        { id: 'duplicados', label: 'Duplicados', desc: 'Detectar y unificar artículos repetidos', icon: <GitMerge className="w-5 h-5 text-indigo-600" /> },
        { id: 'calidad', label: 'Centro de calidad', desc: 'Revisar códigos repetidos y datos faltantes', icon: <ShieldCheck className="w-5 h-5 text-indigo-600" /> },
      ],
    },
    {
      group: 'Control de Stock y Logística',
      items: [
        { id: 'movimientos', label: 'Movimientos e historial', desc: 'Entradas, salidas, ajustes y reversiones', icon: <ArrowLeftRight className="w-5 h-5 text-emerald-600" /> },
        { id: 'logistica', label: 'Traslados e historial logístico', desc: 'Todas las cajas, traslados y retiros múltiples', icon: <Truck className="w-5 h-5 text-emerald-600" /> },
        { id: 'conteos', label: 'Conteo físico y conciliación', desc: 'Sesiones de conteo ciego y ajuste auditable', icon: <ClipboardCheck className="w-5 h-5 text-emerald-600" /> },
        { id: 'alertas', label: 'Alertas operativas', desc: 'Pendientes de stock, cajas y conteos', icon: <Bell className="w-5 h-5 text-rose-600" />, badge: alertsCount || undefined },
        { id: 'estadisticas', label: 'Estadísticas y reportes', desc: 'Métricas por período y exportación CSV', icon: <BarChart3 className="w-5 h-5 text-indigo-600" /> },
      ],
    },
    {
      group: 'Utilidades y Aprendizaje',
      items: [
        { id: 'notas', label: 'Notas rápidas', desc: 'Recordatorios y borradores de movimientos', icon: <StickyNote className="w-5 h-5 text-amber-600" />, badge: draftsCount || undefined },
        { id: 'ayuda', label: 'Ayuda y aprendizaje', desc: '10 tutoriales interactivos y guía offline', icon: <HelpCircle className="w-5 h-5 text-indigo-600" /> },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <div className="afm-module-head">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Más herramientas</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Todas las funciones avanzadas de inventario, control y aprendizaje organizadas en un solo lugar.
          </p>
        </div>
        <button
          onClick={onOpenPractice}
          className="inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs sm:text-sm font-bold shadow-xs self-start sm:self-auto cursor-pointer transition-colors"
        >
          <FlaskConical className="w-4 h-4" />
          Modo Práctica Seguro
        </button>
      </div>

      {sections.map((sec) => (
        <div key={sec.group} className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">{sec.group}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {sec.items.map((item) => (
              <button
                key={item.id}
                onClick={() => onNavigate(item.id)}
                className="afm-panel p-4 text-left hover:border-indigo-400 transition-all flex items-center justify-between gap-3 min-h-[4.5rem] cursor-pointer"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 rounded-xl bg-slate-50 border border-slate-100 shrink-0">{item.icon}</div>
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="text-sm font-bold text-slate-900 [overflow-wrap:anywhere]">{item.label}</span>
                      {item.badge !== undefined && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-2 [overflow-wrap:anywhere]">{item.desc}</p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};
