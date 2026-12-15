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
  onMovementCreated?: () => void;
}

function toMs(ts: any): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts?.toDate === 'function') return ts.toDate().getTime();
  if (typeof ts?.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

export const PhysicalCountView: React.FC<PhysicalCountViewProps> = ({ products, movements, counts, config, onMovementCreated }) => {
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
      onMovementCreated?.();
      showToast(`Diferencia de "${item.productoNombre}" corregida correctamente.`, 'success');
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
    <div className="space-y-4 sm:space-y-5 [overflow-wrap:anywhere]">
      <div className="afm-module-head">
        <div>
          <p className="!mt-0">Contar y guardar el avance no modifica el stock. Al corregir diferencias se ajusta la cantidad con registro auditable.</p>
        </div>
        <button
          onClick={() => {
            setCreating((v) => !v);
            setSelectedCountId(null);
          }}
          aria-expanded={creating}
          className="inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
        >
          <Plus className="w-4 h-4" />
          Nuevo conteo físico
        </button>
      </div>

      {creating && (
        <div className="afm-panel space-y-4">
          <h2 className="afm-section-title">Configurar la sesión de conteo</h2>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="count-scope" className="block text-sm font-semibold text-slate-700 mb-1">Alcance</label>
              <select
                id="count-scope"
                value={alcance}
                onChange={(e) => {
                  const next = e.target.value as CountScope;
                  setAlcance(next);
                  if (next === 'sector') setFiltroValor('sector_1');
                  if (next === 'categoria') setFiltroValor(categories[0] || '');
                }}
                className="w-full min-h-11 px-3 py-2 rounded-xl border border-slate-300 text-base lg:text-sm"
              >
                <option value="sector">Por sector</option>
                <option value="categoria">Por categoría</option>
                <option value="general">General (todo el depósito)</option>
              </select>
            </div>

            {alcance === 'sector' && (
              <div>
                <label htmlFor="count-sector" className="block text-sm font-semibold text-slate-700 mb-1">Sector</label>
                <select
                  id="count-sector"
                  value={filtroValor}
                  onChange={(e) => setFiltroValor(e.target.value)}
                  className="w-full min-h-11 px-3 py-2 rounded-xl border border-slate-300 text-base lg:text-sm"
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
                <label htmlFor="count-category" className="block text-sm font-semibold text-slate-700 mb-1">Categoría</label>
                <select
                  id="count-category"
                  value={filtroValor}
                  onChange={(e) => setFiltroValor(e.target.value)}
                  className="w-full min-h-11 px-3 py-2 rounded-xl border border-slate-300 text-base lg:text-sm"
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
              <label className="inline-flex min-h-11 items-center gap-2 cursor-pointer p-2.5 rounded-xl border border-indigo-200 bg-indigo-50 w-full">
                <input
                  type="checkbox"
                  checked={modoCiego}
                  onChange={(e) => setModoCiego(e.target.checked)}
                  className="w-5 h-5 shrink-0 accent-indigo-600"
                />
                <span className="text-sm font-medium text-slate-700 flex items-center gap-1.5">
                  {modoCiego ? <EyeOff className="w-4 h-4 shrink-0 text-indigo-600" /> : <Eye className="w-4 h-4 shrink-0" />}
                  Contar sin ver el stock registrado
                </span>
              </label>
            </div>
          </div>

          <label className="block text-sm font-semibold text-slate-700">
            Observaciones (opcional)
            <input
              type="text"
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Ej. Control mensual"
              className="afm-input w-full min-h-11 mt-1 px-3 rounded-xl border border-slate-300 text-base font-normal"
            />
          </label>

          <div className="flex flex-wrap justify-end gap-2">
            <button onClick={() => setCreating(false)} className="min-h-11 px-3 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl">
              Cancelar
            </button>
            <button
              onClick={handleCreateSession}
              disabled={saving}
              className="min-h-11 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? 'Creando...' : 'Iniciar conteo'}
            </button>
          </div>
        </div>
      )}

      {selectedCount ? (
        <div className="afm-panel space-y-4">
          <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <button
                onClick={() => setSelectedCountId(null)}
                className="min-h-11 text-sm font-semibold text-indigo-700 hover:underline"
              >
                ← Volver a sesiones
              </button>
              <h2 className="text-lg font-bold text-slate-900">
                {selectedCount.codigo} ·{' '}
                <span className="text-sm font-medium text-slate-600 capitalize">{selectedCount.estado.replace('_', ' ')}</span>
              </h2>
            </div>

            {selectedCount.estado === 'en_curso' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  onClick={() => handleSaveProgress('en_curso')}
                  disabled={saving}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-indigo-200 text-sm font-semibold text-indigo-800 hover:bg-indigo-50 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  Guardar avance
                </button>
                <button
                  onClick={() => handleSaveProgress('finalizado')}
                  disabled={saving}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Finalizar y revisar
                </button>
              </div>
            )}
          </div>

          <div className="afm-search-wrap">
            <Search aria-hidden="true" className="w-5 h-5" />
            <input
              type="search"
              aria-label="Buscar producto por nombre o código en esta sesión"
              value={searchItem}
              onChange={(e) => setSearchItem(e.target.value)}
              placeholder="Buscar producto"
            />
          </div>

          <div className="divide-y divide-slate-200 max-h-[min(65dvh,540px)] overflow-y-auto">
            {!filteredItems.length && <p role="status" className="text-center py-6 text-sm text-slate-600">No hay productos para mostrar.</p>}
            {filteredItems.map((it) => {
              const liveProduct = products.find((p) => p.id === it.productoId);
              const stockActual = liveProduct?.cantidad ?? it.stockTeoricoInicio;
              const diff = it.cantidadFisica !== null ? it.cantidadFisica - stockActual : null;
              const concurrentMovs =
                selectedCount.estado !== 'en_curso'
                  ? getConcurrentMovementsCount(it.productoId, selectedCount.fechaInicioMs || 0)
                  : 0;

              return (
                <div key={it.productoId} className="py-3 px-1 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
                      <p className="text-sm text-amber-900 bg-amber-50 rounded-xl p-2 flex items-start gap-1.5 mt-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        Hubo {concurrentMovs} {concurrentMovs === 1 ? 'movimiento' : 'movimientos'} durante el conteo. Verificá antes de conciliar.
                      </p>
                    )}
                  </div>

                  {selectedCount.estado === 'en_curso' ? (
                    <label className="flex items-center justify-between gap-2 shrink-0 text-sm font-semibold text-slate-700">
                      Cantidad física
                      <input
                        aria-label={`Cantidad física de ${it.productoNombre} ${it.productoCodigo || ''}`}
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
                        className="w-24 min-h-11 px-2 py-2 rounded-xl border border-indigo-300 text-base font-semibold text-center tabular-nums"
                      />
                    </label>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 lg:justify-end">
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
                          aria-label={`Conciliar ${it.productoNombre} ${it.productoCodigo || ''}`}
                          className="min-h-11 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
                        >
                          {reconcilingId === it.productoId ? 'Aplicando...' : 'Corregir diferencia'}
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
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {counts.map((c) => {
            const counted = c.items.filter((i) => i.cantidadFisica !== null).length;
            return (
              <button
                key={c.id}
                onClick={() => openCount(c)}
                className="afm-panel text-left hover:border-indigo-400 transition-colors"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{c.codigo}</span>
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-800 capitalize">
                    {c.estado.replace('_', ' ')}
                  </span>
                </div>
                <span className="block text-sm text-slate-600 mt-2">
                  {c.alcance === 'sector'
                    ? config.sectores.find((s) => s.id === c.filtroValor)?.nombre || c.filtroValor || 'Sector'
                    : c.filtroValor || 'General'}
                  {c.modoCiego && ' · Conteo ciego'}
                </span>
                {c.observaciones && <span className="block text-sm text-slate-600 mt-1">{c.observaciones}</span>}
                <span className="block mt-3 text-sm text-indigo-800 font-semibold tabular-nums">
                  {counted} de {c.items.length} productos contados
                </span>
                <span aria-hidden="true" className="block mt-2 h-2 rounded-full bg-indigo-50">
                  <span className="block h-full rounded-full bg-indigo-600" style={{ width: `${100 * counted / (c.items.length || 1)}%` }} />
                </span>
              </button>
            );
          })}
          {counts.length === 0 && (
            <div className="afm-panel col-span-full text-center text-sm text-slate-600">
              <ClipboardCheck className="w-8 h-8 mx-auto mb-2 text-indigo-600" />
              Todavía no creaste ninguna sesión de conteo físico.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
