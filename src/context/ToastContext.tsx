import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType, duration?: number) => void;
}

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 3500,
  info: 4500,
  warning: 6500,
  error: 0, // Persistente hasta que el usuario lo cierre o resuelva
};

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'success', duration?: number) => {
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      let reusedExisting = false;
      setToasts((prev) => {
        if (prev.some((t) => t.message === message && t.type === type)) {
          reusedExisting = true;
          return prev;
        }
        return [...prev.slice(-1), { id, message, type }];
      });

      const effectiveDuration = duration !== undefined ? duration : DEFAULT_DURATIONS[type];
      if (!reusedExisting && effectiveDuration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, effectiveDuration);
      }
    },
    [removeToast]
  );

  const icons = {
    success: <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />,
    error: <AlertCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />,
    warning: <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />,
    info: <Info className="w-5 h-5 text-indigo-600 flex-shrink-0" />,
  };

  const borderClasses = {
    success: 'border-l-4 border-l-emerald-500 bg-white text-slate-800 shadow-lg',
    error: 'border-l-4 border-l-rose-600 bg-white text-slate-900 shadow-xl ring-1 ring-rose-200',
    warning: 'border-l-4 border-l-amber-500 bg-white text-slate-800 shadow-lg',
    info: 'border-l-4 border-l-indigo-500 bg-white text-slate-800 shadow-lg',
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {/* Posicionado abajo a la derecha (encima de MobileNav en móvil) para nunca tapar botones superiores */}
      <div
        aria-live="polite"
        className="fixed bottom-20 md:bottom-5 right-0 z-[80] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-3"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-start justify-between gap-2 p-3.5 rounded-2xl border border-slate-200 transition-all transform animate-in fade-in slide-in-from-bottom-2 ${borderClasses[toast.type]}`}
          >
            <div className="flex items-start gap-2.5 pr-1 min-w-0">
              <span className="mt-0.5">{icons[toast.type]}</span>
              <span className="text-sm font-medium leading-snug [overflow-wrap:anywhere]">{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Cerrar notificación"
              className="grid h-9 w-9 place-items-center shrink-0 hover:bg-slate-100 rounded-xl text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast debe ser usado dentro de un ToastProvider');
  }
  return context;
};
