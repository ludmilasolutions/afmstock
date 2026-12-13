import React, { useState } from 'react';
import { FlaskConical, RotateCcw, X, ArrowDownCircle, ArrowUpCircle, Package, CheckCircle2, Undo2 } from 'lucide-react';
import {
  createInitialPracticeState,
  practiceEntry,
  practiceExit,
  practicePrepareBox,
  practiceReceiveBox,
  practiceRevertMovement,
  type PracticeState,
} from '@/services/practiceSandbox';

interface PracticeSandboxModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PracticeSandboxModal: React.FC<PracticeSandboxModalProps> = ({ isOpen, onClose }) => {
  const [state, setState] = useState<PracticeState>(() => createInitialPracticeState());
  const [selectedProdId, setSelectedProdId] = useState<string>('prac-1');
  const [qty, setQty] = useState<string>('5');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const runAction = (fn: () => PracticeState, msg: string) => {
    setError(null);
    try {
      setState(fn());
      setFeedback(msg);
    } catch (err: any) {
      setError(err.message || 'No se pudo realizar la acción.');
    }
  };

  const numQty = parseInt(qty, 10) || 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Banner permanente obligatorio */}
        <div className="bg-amber-400 text-slate-950 px-4 py-2.5 flex items-center justify-between gap-2 font-bold text-xs sm:text-sm">
          <span className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 shrink-0" />
            MODO PRÁCTICA — No modifica el stock real
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setState(createInitialPracticeState());
                setFeedback('Práctica reiniciada a valores iniciales.');
                setError(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-950/10 hover:bg-slate-950/20 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reiniciar
            </button>
            <button
              onClick={onClose}
              aria-label="Salir del modo práctica"
              className="p-1 rounded-lg bg-slate-950/10 hover:bg-slate-950/20"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
          <p className="text-sm text-slate-600">
            Probá entradas, salidas, cajas, recepciones y reversiones con productos ficticios. Nada de lo que hagas aquí toca el inventario real de Ferretería Carnevale.
          </p>

          {feedback && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              {feedback}
            </div>
          )}
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              {error}
            </div>
          )}

          {/* Controles rápidos */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Producto de práctica</label>
                <select
                  value={selectedProdId}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  {state.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} — {p.marca} (Stock: {p.cantidad})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Cantidad</label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => runAction(() => practiceEntry(state, selectedProdId, numQty), 'Suma de stock simulada (+stock).')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
              >
                <ArrowDownCircle className="w-4 h-4" />
                Sumar stock ahora
              </button>
              <button
                onClick={() => runAction(() => practiceExit(state, selectedProdId, numQty), 'Salida física simulada registrada (-stock).')}
                className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
              >
                <ArrowUpCircle className="w-4 h-4" />
                Retiro / Salida
              </button>
              <button
                onClick={() =>
                  runAction(
                    () => practicePrepareBox(state, selectedProdId, numQty),
                    'Caja preparada (fijate que el stock simulado NO cambió todavía).'
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
              >
                <Package className="w-4 h-4" />
                Preparar caja (sin sumar stock)
              </button>
            </div>
          </div>

          {/* Cajas simuladas */}
          {state.boxes.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Cajas de práctica</h3>
              <div className="space-y-2">
                {state.boxes.map((b) => (
                  <div key={b.codigo} className="p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs min-w-0 [overflow-wrap:anywhere]">
                      <span className="font-bold text-slate-900">{b.codigo}</span> ·{' '}
                      <span className="text-slate-600">
                        {b.items[0].nombre} ({b.items[0].marca}) × {b.items[0].cantidad}
                      </span>
                    </div>
                    {b.estado === 'preparada' ? (
                      <button
                        onClick={() =>
                          runAction(
                            () => practiceReceiveBox(state, b.codigo),
                            `Caja ${b.codigo} recibida: recién ahora se sumó al stock simulado.`
                          )
                        }
                        className="inline-flex items-center justify-center gap-1 min-h-10 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Recibir caja
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-700 shrink-0">Recibida ✓</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Historial simulado con reversión */}
          {state.movements.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Movimientos simulados</h3>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {state.movements.slice(0, 6).map((m) => (
                  <div key={m.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white">
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="font-bold text-slate-800">{m.tipo.toUpperCase()}</span> · {m.productoNombre} ({m.cantidad})
                      <span className="text-slate-500 ml-1">— {m.nota}</span>
                    </div>
                    {!m.revertido && m.tipo !== 'reversion' && (
                      <button
                        onClick={() =>
                          runAction(() => practiceRevertMovement(state, m.id), `Movimiento ${m.id} revertido conservando historial.`)
                        }
                        className="inline-flex items-center justify-center gap-1 min-h-10 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 shrink-0 cursor-pointer"
                      >
                        <Undo2 className="w-3 h-3" />
                        Revertir
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
