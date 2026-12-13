import React, { useState } from 'react';
import { Bell, AlertTriangle, Info, Clock, CheckCircle2, ArrowRight, RotateCcw } from 'lucide-react';
import type { AlertSeverity, OperationalAlert } from '../types/operations';

interface AlertsViewProps {
  alerts: OperationalAlert[];
  onNavigate: (section: string) => void;
  onDismiss: (alertId: string, hours?: number) => void;
  onRestoreAll: () => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({ alerts, onNavigate, onDismiss, onRestoreAll }) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | AlertSeverity>('all');

  const filtered = severityFilter === 'all' ? alerts : alerts.filter((a) => a.severidad === severityFilter);

  const badgeStyle: Record<AlertSeverity, string> = {
    alta: 'bg-rose-100 text-rose-800 border-rose-200',
    media: 'bg-amber-100 text-amber-800 border-amber-200',
    baja: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <div className="space-y-4 sm:space-y-5 [overflow-wrap:anywhere]">
      <div className="afm-module-head">
        <div>
          <h1>
            <Bell aria-hidden="true" />
            Alertas operativas
          </h1>
          <p>Filtrá por prioridad y abrí la tarea pendiente desde cada alerta.</p>
        </div>
        <button
          onClick={onRestoreAll}
          className="inline-flex items-center justify-center min-h-11 gap-2 px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-sm font-semibold text-indigo-800 hover:bg-indigo-100"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restaurar descartadas
        </button>
      </div>

      <div className="afm-filter-row" role="group" aria-label="Filtrar por prioridad">
        {(['all', 'alta', 'media', 'baja'] as const).map((sev) => (
          <button
            key={sev}
            onClick={() => setSeverityFilter(sev)}
            aria-pressed={severityFilter === sev}
            className={`min-h-11 px-3.5 py-2 rounded-xl text-sm font-semibold border transition-colors ${
              severityFilter === sev
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {sev === 'all' ? `Todas (${alerts.length})` : sev === 'alta' ? 'Alta prioridad' : sev === 'media' ? 'Media' : 'Informativa'}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="afm-panel text-center space-y-2" role="status">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <p className="font-semibold text-slate-900">Todo al día</p>
          <p className="text-sm text-slate-500">No hay alertas pendientes en esta categoría.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((a) => (
            <div
              key={a.id}
              className="afm-panel flex flex-col xl:flex-row xl:items-center justify-between gap-4"
            >
              <div className="flex min-w-0 items-start gap-3">
                <div className={`p-2.5 rounded-xl border shrink-0 ${badgeStyle[a.severidad]}`}>
                  {a.severidad === 'alta' ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <Info className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold text-slate-900">{a.titulo}</h2>
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badgeStyle[a.severidad]}`}>
                      {a.severidad.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 mt-0.5">{a.detalle}</p>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 xl:shrink-0" role="group" aria-label={a.titulo}>
                <button
                  onClick={() => onDismiss(a.id, 24)}
                  title="Posponer 24 horas"
                  className="inline-flex min-h-11 items-center justify-center gap-1 px-1.5 sm:px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Posponer 24 h
                </button>
                <button
                  onClick={() => onDismiss(a.id)}
                  className="min-h-11 px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Descartar
                </button>
                <button
                  onClick={() => onNavigate(a.targetSection)}
                  className="col-span-2 inline-flex min-h-11 items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
                >
                  Resolver
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
