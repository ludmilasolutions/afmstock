import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X, CheckCircle2, Sparkles } from 'lucide-react';
import type { InteractiveTutorial } from '@/data/tutorialsData';

interface InteractiveTourOverlayProps {
  tutorial: InteractiveTutorial | null;
  onNavigate: (section: string) => void;
  onComplete: (tutorialId: string) => void;
  onClose: () => void;
}

export const InteractiveTourOverlay: React.FC<InteractiveTourOverlayProps> = ({
  tutorial,
  onNavigate,
  onComplete,
  onClose,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [highlightRect, setHighlightRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    setStepIndex(0);
  }, [tutorial?.id]);

  const step = tutorial?.steps[stepIndex];

  useEffect(() => {
    if (!tutorial || !step) return;
    if (step.targetSection) {
      onNavigate(step.targetSection);
    }

    const timer = window.setTimeout(() => {
      if (step.targetSelector) {
        const el = document.querySelector(step.targetSelector);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setHighlightRect(el.getBoundingClientRect());
          return;
        }
      }
      setHighlightRect(null);
    }, 220);

    return () => window.clearTimeout(timer);
  }, [tutorial, stepIndex]);

  if (!tutorial || !step) return null;

  const isFirst = stepIndex === 0;
  const isLast = stepIndex === tutorial.steps.length - 1;

  return (
    <div className="fixed inset-0 z-[60] pointer-events-none" role="dialog" aria-modal="true" aria-label={tutorial.title}>
      {/* Oscurecimiento suave */}
      <div className="absolute inset-0 bg-slate-950/55 pointer-events-auto" onClick={onClose} />

      {/* Resaltado visual del elemento si existe en pantalla */}
      {highlightRect && (
        <div
          className="fixed rounded-2xl ring-4 ring-indigo-400 bg-transparent pointer-events-none transition-all duration-300 shadow-[0_0_0_9999px_rgba(15,23,42,0.55)]"
          style={{
            top: Math.max(8, highlightRect.top - 6),
            left: Math.max(8, highlightRect.left - 6),
            width: highlightRect.width + 12,
            height: highlightRect.height + 12,
          }}
        />
      )}

      {/* Tarjeta flotante responsive (siempre accesible en móvil y escritorio) */}
      <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:w-[400px] bg-white rounded-3xl shadow-2xl border border-indigo-200 p-5 pointer-events-auto space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-indigo-600">
              <Sparkles className="w-3.5 h-3.5" />
              Tutorial {tutorial.number} · Paso {stepIndex + 1} de {tutorial.steps.length}
            </span>
            <h3 className="text-base font-bold text-slate-900 mt-0.5">{step.title}</h3>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar tutorial"
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Barra de progreso */}
        <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-indigo-600 transition-all duration-300"
            style={{ width: `${((stepIndex + 1) / tutorial.steps.length) * 100}%` }}
          />
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">{step.body}</p>

        {step.highlightTip && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900">
            {step.highlightTip}
          </div>
        )}

        <div className="flex items-center justify-between pt-2 gap-2">
          <button
            onClick={onClose}
            className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-2 py-1.5"
          >
            Saltar
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                onClick={() => setStepIndex((i) => i - 1)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ChevronLeft className="w-4 h-4" />
                Anterior
              </button>
            )}

            {!isLast ? (
              <button
                onClick={() => setStepIndex((i) => i + 1)}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700"
              >
                Siguiente
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={() => {
                  onComplete(tutorial.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                <CheckCircle2 className="w-4 h-4" />
                Finalizar
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
