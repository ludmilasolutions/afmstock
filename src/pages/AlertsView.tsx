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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Bell className="w-6 h-6 text-indigo-600" />
            Centro de Alertas Operativas
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Detecta automáticamente cajas pendientes, stock bajo, duplicados, conteos sin conciliar y ubicaciones faltantes.
          </p>
        </div>
        <button
          onClick={onRestoreAll}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restaurar descartadas
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(['all', 'alta', 'media', 'baja'] as const).map((sev) => (
          <button
            key={sev}
            onClick={() => setSeverityFilter(sev)}
            className={`px-3.5 py-1.5 rounded-xl text-sm font-medium border transition-colors ${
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
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
          <p className="font-semibold text-slate-900">Todo al día</p>
          <p className="text-sm text-slate-500">No hay alertas pendientes en esta categoría.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((a) => (
            <div
              key={a.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
            >
              <div className="flex items-start gap-3">
                <div className={`p-2 rounded-xl border shrink-0 ${badgeStyle[a.severidad]}`}>
                  {a.severidad === 'alta' ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : (
                    <Info className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-900">{a.titulo}</h3>
                    <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badgeStyle[a.severidad]}`}>
                      {a.severidad.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 mt-0.5">{a.detalle}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => onDismiss(a.id, 24)}
                  title="Posponer 24 horas"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Posponer
                </button>
                <button
                  onClick={() => onDismiss(a.id)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  Descartar
                </button>
                <button
                  onClick={() => onNavigate(a.targetSection)}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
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
