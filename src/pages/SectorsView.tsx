import React, { useMemo, useState } from 'react';
import { MapPin, MapPinOff, Search, Save, CheckSquare, Square, Settings2 } from 'lucide-react';
import type { Producto } from '../types/product';
import type { DepositoConfig, SectorId } from '../types/operations';
import { assignProductSector, bulkAssignSector, saveDepositoConfig } from '../services/sectorsService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

interface SectorsViewProps {
  products: Producto[];
  config: DepositoConfig;
}

export const SectorsView: React.FC<SectorsViewProps> = ({ products, config }) => {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [filterSector, setFilterSector] = useState<string>('sin_ubicacion');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTarget, setBulkTarget] = useState<SectorId>('sector_1');
  const [savingBulk, setSavingBulk] = useState(false);

  const [editingNames, setEditingNames] = useState(false);
  const [draftNames, setDraftNames] = useState(() => config.sectores.map((s) => s.nombre));
  const [savingNames, setSavingNames] = useState(false);

  const activeProducts = useMemo(
    () => products.filter((p) => !p.archivado && !p.unificadoEnId),
    [products]
  );

  const countsBySector = useMemo(() => {
    const map: Record<string, number> = { sin_ubicacion: 0, sector_1: 0, sector_2: 0, sector_3: 0 };
    for (const p of activeProducts) {
      if (p.sector && map[p.sector] !== undefined) map[p.sector]++;
      else map.sin_ubicacion++;
    }
    return map;
  }, [activeProducts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter((p) => {
      if (filterSector === 'sin_ubicacion' && p.sector) return false;
      if (filterSector !== 'all' && filterSector !== 'sin_ubicacion' && p.sector !== filterSector) return false;
      if (!q) return true;
      return (
        (p.nombre || '').toLowerCase().includes(q) ||
        (p.codigo || '').toLowerCase().includes(q) ||
        (p.categoria || '').toLowerCase().includes(q)
      );
    });
  }, [activeProducts, filterSector, search]);

  const getSectorName = (id?: string) => config.sectores.find((s) => s.id === id)?.nombre || 'Sin asignar';

  const handleSaveNames = async () => {
    setSavingNames(true);
    try {
      await saveDepositoConfig({
        ...config,
        sectores: config.sectores.map((s, idx) => ({
          ...s,
          nombre: draftNames[idx]?.trim() || `Sector ${idx + 1}`,
        })),
      });
      setEditingNames(false);
      showToast('Nombres de sectores actualizados.', 'success');
    } catch (err: any) {
      showToast(err.message || 'No se pudieron guardar los sectores.', 'error');
    } finally {
      setSavingNames(false);
    }
  };

  const handleSingleAssign = async (productId: string, sectorId: string) => {
    try {
      await assignProductSector(productId, sectorId, user?.email || 'usuario');
      showToast('Ubicación actualizada.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Error al asignar sector.', 'error');
    }
  };

  const handleBulkAssign = async () => {
    if (!selectedIds.length) return;
    setSavingBulk(true);
    try {
      const n = await bulkAssignSector(selectedIds, bulkTarget, user?.email || 'usuario');
      setSelectedIds([]);
      showToast(`${n} productos asignados a ${getSectorName(bulkTarget)}.`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Error en asignación masiva.', 'error');
    } finally {
      setSavingBulk(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-4 sm:space-y-5 [overflow-wrap:anywhere]">
      <div className="afm-module-head">
        <div>
          <h1>
            <MapPin aria-hidden="true" />
            Sectores del depósito
          </h1>
          <p>Organizá los productos por ubicación. Asignar un sector no modifica el stock.</p>
        </div>
        <button
          onClick={() => {
            setDraftNames(config.sectores.map((s) => s.nombre));
            setEditingNames((v) => !v);
          }}
          aria-expanded={editingNames}
          className="inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-sm font-semibold text-indigo-800 hover:bg-indigo-100"
        >
          <Settings2 className="w-4 h-4" />
          Configurar nombres
        </button>
      </div>

      {editingNames && (
        <div className="afm-panel space-y-4">
          <h2 className="afm-section-title">Nombres de los sectores</h2>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {config.sectores.map((s, idx) => (
              <div key={s.id}>
                <label htmlFor={`name-${s.id}`} className="block text-sm font-semibold text-slate-700 mb-1">Sector {idx + 1}</label>
                <input
                  id={`name-${s.id}`}
                  type="text"
                  value={draftNames[idx] || ''}
                  onChange={(e) => {
                    const next = [...draftNames];
                    next[idx] = e.target.value;
                    setDraftNames(next);
                  }}
                  className="afm-input w-full min-h-11 px-3 rounded-xl border border-slate-300 focus:border-indigo-600"
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              onClick={() => setEditingNames(false)}
              className="min-h-11 px-3 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
            >
              Cancelar
            </button>
            <button
              onClick={handleSaveNames}
              disabled={savingNames}
              className="inline-flex min-h-11 items-center gap-1.5 px-4 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {savingNames ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </div>
      )}

      {/* Tarjetas de resumen por sector */}
      <div role="group" aria-label="Filtrar por sector" className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {config.sectores.map((s) => (
          <button
            key={s.id}
            onClick={() => setFilterSector(s.id)}
            aria-pressed={filterSector === s.id}
            className={`flex flex-col items-start text-left p-3 sm:p-4 rounded-2xl border shadow-xs transition-colors ${
              filterSector === s.id
                ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500'
                : 'border-slate-200 bg-white hover:border-indigo-300'
            }`}
          >
            <span className="flex items-start gap-1.5 text-sm font-semibold text-slate-800 mb-2">
              <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-indigo-600" /> {s.nombre}
            </span>
            <strong className="mt-auto text-2xl tabular-nums text-indigo-800">{countsBySector[s.id] || 0}</strong>
            <span className="text-xs text-slate-600">{countsBySector[s.id] === 1 ? 'producto' : 'productos'}</span>
          </button>
        ))}
        <button
          onClick={() => setFilterSector('sin_ubicacion')}
          aria-pressed={filterSector === 'sin_ubicacion'}
          className={`flex flex-col items-start text-left p-3 sm:p-4 rounded-2xl border shadow-xs transition-colors ${
            filterSector === 'sin_ubicacion'
              ? 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-500'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <span className="flex items-start gap-1.5 text-sm font-semibold text-amber-900 mb-2">
            <MapPinOff className="w-4 h-4 mt-0.5 shrink-0" /> Sin ubicación
          </span>
          <strong className="mt-auto text-2xl tabular-nums text-amber-900">{countsBySector.sin_ubicacion}</strong>
          <span className="text-xs text-amber-900">por asignar</span>
        </button>
      </div>

      {/* Buscador y acción masiva */}
      <div className="afm-panel space-y-3">
        <h2 className="afm-section-title">
          {filterSector === 'all' ? 'Todos los productos' : filterSector === 'sin_ubicacion' ? 'Productos sin ubicación' : getSectorName(filterSector)}
        </h2>
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="afm-search-wrap min-w-0 flex-1">
            <Search aria-hidden="true" className="w-5 h-5" />
            <input
              type="search"
              aria-label="Buscar producto por nombre, código o categoría"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto"
            />
          </div>
          <button
            onClick={() => setFilterSector('all')}
            aria-pressed={filterSector === 'all'}
            className={`px-3 py-2 min-h-11 rounded-xl text-sm font-semibold border ${
              filterSector === 'all' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-50'
            }`}
          >
            Ver todos ({activeProducts.length})
          </button>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-indigo-50 border border-indigo-200">
            <span className="text-sm font-semibold text-indigo-900">
              {selectedIds.length} producto{selectedIds.length === 1 ? '' : 's'} seleccionado{selectedIds.length === 1 ? '' : 's'}
            </span>
            <div className="flex min-w-0 w-full lg:w-auto flex-col lg:flex-row gap-2">
              <select
                aria-label="Sector para los productos seleccionados"
                value={bulkTarget}
                onChange={(e) => setBulkTarget(e.target.value as SectorId)}
                className="px-3 min-h-11 min-w-0 lg:max-w-60 rounded-xl border border-indigo-300 bg-white text-base lg:text-sm"
              >
                {config.sectores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </select>
              <button
                onClick={handleBulkAssign}
                disabled={savingBulk}
                className="px-3 min-h-11 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
              >
                {savingBulk ? 'Asignando...' : 'Asignar selección'}
              </button>
            </div>
          </div>
        )}

        <div className="divide-y divide-slate-100 lg:max-h-[520px] lg:overflow-y-auto">
          {filtered.slice(0, 150).map((p) => {
            const isSelected = selectedIds.includes(p.id);
            return (
              <div key={p.id} className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${isSelected ? 'bg-indigo-50/70' : ''}`}>
                <div className="flex items-center gap-1 min-w-0">
                  <button
                    onClick={() => toggleSelect(p.id)}
                    className="grid place-items-center w-11 h-11 rounded-xl text-slate-500 hover:text-indigo-600 shrink-0"
                    aria-label={`Seleccionar ${p.nombre} ${p.codigo || ''}`}
                    aria-pressed={isSelected}
                  >
                    {isSelected ? <CheckSquare className="w-5 h-5 text-indigo-600" /> : <Square className="w-5 h-5" />}
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{p.nombre}</p>
                    <p className="text-xs text-slate-500">
                      {p.marca ? <span className="font-semibold text-indigo-700">{p.marca}</span> : <span>Sin marca</span>}
                      {' · '}{p.codigo || 'Sin código'} · Stock: <span className="font-semibold text-slate-700">{p.cantidad}</span>
                    </p>
                  </div>
                </div>
                <select
                  aria-label={`Sector de ${p.nombre} ${p.codigo || ''}`}
                  value={p.sector || ''}
                  onChange={(e) => handleSingleAssign(p.id, e.target.value)}
                  className="min-w-0 w-full sm:w-44 lg:w-60 min-h-11 px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-base sm:text-sm font-medium text-slate-700 shrink-0"
                >
                  <option value="">Sin asignar</option>
                  {config.sectores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nombre}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-500">No hay productos en este filtro.</p>
          )}
          {filtered.length > 150 && (
            <p className="py-3 text-center text-xs text-slate-500">
              Mostrando los primeros 150 de {filtered.length}. Usá el buscador para acotar.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
