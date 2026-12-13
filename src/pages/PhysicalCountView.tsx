import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Plus, EyeOff, Eye, Save, CheckCircle2, AlertTriangle, Search } from 'lucide-react';
import type { Producto } from '../types/product';
import type { Movimiento } from '../types/movement';
import type { ConteoFisico, CountItem, CountScope, DepositoConfig } from '../types/operations';
import { createCountSession, reconcileCountItem, saveCountProgress } from '../services/physicalCountService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface PhysicalCountViewProps {
  products: Producto[];
  movements: Movimiento[];
  counts: ConteoFisico[];
  config: DepositoConfig;
}

function toMs(ts: any): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts?.toDate === 'function') return ts.toDate().getTime();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

export const PhysicalCountView: React.FC<PhysicalCountViewProps> = ({ products, movements, counts, config }) => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [selectedCountId, setSelectedCountId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [alcance, setAlcance] = useState<CountScope>('sector');
  const [filtroValor, setFiltroValor] = useState('sector_1');
  const [modoCiego, setModoCiego] = useState(true);
  const [observaciones, setObservaciones] = useState('');
  const [searchItem, setSearchItem] = useState('');
  const [saving, setSaving] = useState(false);
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);

  const activeProducts = useMemo(
    () => products.filter((p) => !p.archivado && !p.unificadoEnId),
    [products]
  );

  const categories = useMemo(
    () => Array.from(new Set(activeProducts.map((p) => p.categoria || 'Sin categoría'))).sort(),
    [activeProducts]
  );

  const selectedCount = useMemo(
    () => counts.find((c) => c.id === selectedCountId) || null,
    [counts, selectedCountId]
  );

  const [localItems, setLocalItems] = useState<CountItem[]>([]);

  const openCount = (c: ConteoFisico) => {
    setSelectedCountId(c.id);
    setLocalItems(c.items.map((it) => ({ ...it })));
    setSearchItem('');
  };

  const handleCreateSession = async () => {
    let targetProducts = activeProducts;
    if (alcance === 'sector') {
      targetProducts = activeProducts.filter((p) => p.sector === filtroValor);
    } else if (alcance === 'categoria') {
      targetProducts = activeProducts.filter((p) => (p.categoria || 'Sin categoría') === filtroValor);
    }

    if (targetProducts.length === 0) {
      showToast('No hay productos activos para el alcance seleccionado.', 'error');
      return;
    }

    setSaving(true);
    try {
      const items: CountItem[] = targetProducts.map((p) => ({
        productoId: p.id,
        productoNombre: p.nombre,
        productoCodigo: p.codigo || '',
        ...(p.marca ? { productoMarca: p.marca } : {}),
        sector: p.sector || '',
        stockTeoricoInicio: p.cantidad || 0,
        cantidadFisica: null,
      }));
      const created = await createCountSession({
        alcance,
        filtroValor: alcance === 'general' ? 'Todo el depósito' : filtroValor,
        modoCiego,
        items,
        observaciones,
      });
      setCreating(false);
      setObservaciones('');
      setSelectedCountId(created.id);
      setLocalItems(items);
      showToast(`Conteo ${created.codigo} iniciado (no modifica stock).`, 'success');
    } catch (err: any) {
      showToast(err.message || 'No se pudo iniciar el conteo.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProgress = async (estado: 'en_curso' | 'finalizado') => {
    if (!selectedCount) return;
    setSaving(true);
    try {
      await saveCountProgress(selectedCount.id, localItems, estado);
      showToast(
        estado === 'finalizado'
          ? 'Conteo finalizado. Ya podés revisar diferencias y conciliar.'
          : 'Avance guardado sin modificar el stock.',
        'success'
      );
    } catch (err: any) {
      showToast(err.message || 'Error al guardar el conteo.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReconcile = async (item: CountItem) => {
    if (!selectedCount || item.cantidadFisica === null) return;
    setReconcilingId(item.productoId);
    try {
      await reconcileCountItem({
        countId: selectedCount.id,
        productoId: item.productoId,
        cantidadFisicaConfirmada: item.cantidadFisica,
        userEmail: user?.email || 'usuario',
      });
      setLocalItems((prev) =>
        prev.map((it) => (it.productoId === item.productoId ? { ...it, conciliado: true } : it))
      );
      showToast(`Stock de "${item.productoNombre}" conciliado atómicamente.`, 'success');
    } catch (err: any) {
      showToast(err.message || 'No se pudo conciliar el producto.', 'error');
    } finally {
      setReconcilingId(null);
    }
  };

  const getConcurrentMovementsCount = (productoId: string, sinceMs: number) => {
    return movements.filter((m) => m.productoId === productoId && toMs(m.fecha) > sinceMs).length;
  };

  const filteredItems = useMemo(() => {
    const q = searchItem.trim().toLowerCase();
    if (!q) return localItems;
    return localItems.filter(
      (it) => it.productoNombre.toLowerCase().includes(q) || it.productoCodigo.toLowerCase().includes(q)
    );
  }, [localItems, searchItem]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ClipboardCheck className="w-6 h-6 text-indigo-600" />
            Conteo Físico y Conciliación
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Contá el depósito sin alterar existencias y conciliá diferencias de forma auditable y transaccional.
          </p>
        </div>
        <button
          onClick={() => {
            setCreating((v) => !v);
            setSelectedCountId(null);
          }}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
        >
          <Plus className="w-4 h-4" />
          Nuevo conteo físico
        </button>
      </div>

      {creating && (
        <div className="bg-white rounded-2xl border border-indigo-200 p-5 space-y-4 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">Configurar nueva sesión de conteo</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Alcance</label>
              <select
                value={alcance}
                onChange={(e) => {
                  const next = e.target.value as CountScope;
                  setAlcance(next);
                  if (next === 'sector') setFiltroValor('sector_1');
                  if (next === 'categoria') setFiltroValor(categories[0] || '');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              >
                <option value="sector">Por sector</option>
                <option value="categoria">Por categoría</option>
                <option value="general">General (todo el depósito)</option>
              </select>
            </div>

            {alcance === 'sector' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Sector</label>
                <select
                  value={filtroValor}
                  onChange={(e) => setFiltroValor(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {config.sectores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {alcance === 'categoria' && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Categoría</label>
                <select
                  value={filtroValor}
                  onChange={(e) => setFiltroValor(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-end">
              <label className="inline-flex items-center gap-2 cursor-pointer p-2 rounded-xl border border-slate-200 w-full">
                <input
                  type="checkbox"
                  checked={modoCiego}
                  onChange={(e) => setModoCiego(e.target.checked)}
                  className="rounded text-indigo-600"
                />
                <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                  {modoCiego ? <EyeOff className="w-4 h-4 text-indigo-600" /> : <Eye className="w-4 h-4" />}
                  Conteo ciego (ocultar stock teórico)
                </span>
              </label>
            </div>
          </div>

          <input
            type="text"
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Observaciones opcionales (ej. Control mensual pasillo central)"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />

          <div className="flex justify-end gap-2">
            <button onClick={() => setCreating(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-xl">
              Cancelar
            </button>
            <button
              onClick={handleCreateSession}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Creando...' : 'Iniciar conteo'}
            </button>
          </div>
        </div>
      )}

      {selectedCount ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <button
                onClick={() => setSelectedCountId(null)}
                className="text-xs font-semibold text-indigo-600 hover:underline mb-1"
              >
                ← Volver a sesiones
              </button>
              <h2 className="text-lg font-bold text-slate-900">
                {selectedCount.codigo} ·{' '}
                <span className="text-sm font-medium text-slate-600 capitalize">{selectedCount.estado.replace('_', ' ')}</span>
              </h2>
            </div>

            {selectedCount.estado === 'en_curso' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleSaveProgress('en_curso')}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Save className="w-4 h-4" />
                  Guardar avance
                </button>
                <button
                  onClick={() => handleSaveProgress('finalizado')}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Finalizar y revisar
                </button>
              </div>
            )}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchItem}
              onChange={(e) => setSearchItem(e.target.value)}
              placeholder="Buscar producto en esta sesión..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {filteredItems.map((it) => {
              const liveProduct = products.find((p) => p.id === it.productoId);
              const stockActual = liveProduct?.cantidad ?? it.stockTeoricoInicio;
              const diff = it.cantidadFisica !== null ? it.cantidadFisica - stockActual : null;
              const concurrentMovs =
                selectedCount.estado !== 'en_curso'
                  ? getConcurrentMovementsCount(it.productoId, selectedCount.fechaInicioMs || 0)
                  : 0;

              return (
                <div key={it.productoId} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">
                      {it.productoNombre}
                      {it.productoMarca && (
                        <span className="ml-1.5 text-xs font-semibold text-indigo-700">· {it.productoMarca}</span>
                      )}
                    </p>
                    <p className="text-xs text-slate-500">
                      {it.productoCodigo || 'Sin código'}
                      {(!selectedCount.modoCiego || selectedCount.estado !== 'en_curso') && (
                        <> · Stock sistema: <strong>{stockActual}</strong></>
                      )}
                    </p>
                    {concurrentMovs > 0 && !it.conciliado && (
                      <p className="text-xs text-amber-700 flex items-center gap-1 mt-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Hubo {concurrentMovs} movimiento(s) durante el conteo. Verificá antes de conciliar.
                      </p>
                    )}
                  </div>

                  {selectedCount.estado === 'en_curso' ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="text-xs text-slate-500">Físico:</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={it.cantidadFisica === null ? '' : it.cantidadFisica}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const val = raw === '' ? null : Math.max(0, Number(raw));
                          setLocalItems((prev) =>
                            prev.map((x) => (x.productoId === it.productoId ? { ...x, cantidadFisica: val } : x))
                          );
                        }}
                        placeholder="—"
                        className="w-24 px-3 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-center"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-sm font-semibold text-slate-700">
                        Contado: {it.cantidadFisica === null ? 'Sin contar' : it.cantidadFisica}
                      </span>
                      {diff !== null && (
                        <span
                          className={`text-xs font-bold px-2 py-1 rounded-lg ${
                            diff === 0
                              ? 'bg-emerald-50 text-emerald-700'
                              : diff > 0
                              ? 'bg-indigo-50 text-indigo-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {diff === 0 ? 'OK' : diff > 0 ? `+${diff}` : diff}
                        </span>
                      )}
                      {it.conciliado ? (
                        <span className="text-xs font-semibold text-emerald-600">Conciliado ✓</span>
                      ) : diff !== null && diff !== 0 ? (
                        <button
                          onClick={() => handleReconcile(it)}
                          disabled={reconcilingId === it.productoId}
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {reconcilingId === it.productoId ? 'Aplicando...' : 'Conciliar'}
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {counts.map((c) => {
            const counted = c.items.filter((i) => i.cantidadFisica !== null).length;
            return (
              <button
                key={c.id}
                onClick={() => openCount(c)}
                className="text-left bg-white rounded-2xl border border-slate-200 p-4 hover:border-indigo-400 transition-all shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{c.codigo}</span>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 capitalize">
                    {c.estado.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-sm text-slate-600 mt-1">
                  Alcance: {c.alcance} ({c.filtroValor || 'General'}) · {counted}/{c.items.length} contados
                </p>
                {c.observaciones && <p className="text-xs text-slate-500 mt-1 truncate">{c.observaciones}</p>}
              </button>
            );
          })}
          {counts.length === 0 && (
            <div className="col-span-full bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
              Todavía no creaste ninguna sesión de conteo físico.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
