import React, { useMemo, useState } from 'react';
import { MapPin, Search, Save, CheckSquare, Square, Settings2 } from 'lucide-react';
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-6 h-6 text-indigo-600" />
            Sectores del Depósito
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Organizá el inventario en los 3 sectores físicos del depósito sin alterar existencias.
          </p>
        </div>
        <button
          onClick={() => {
            setDraftNames(config.sectores.map((s) => s.nombre));
            setEditingNames((v) => !v);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <Settings2 className="w-4 h-4" />
          Configurar nombres
        </button>
      </div>

      {editingNames && (
        <div className="bg-white rounded-2xl border border-indigo-200 p-4 space-y-3 shadow-sm">
          <p className="text-sm font-semibold text-slate-800">Nombres de los 3 sectores físicos</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {config.sectores.map((s, idx) => (
              <div key={s.id}>
                <label className="block text-xs font-medium text-slate-500 mb-1">Sector {idx + 1}</label>
                <input
                  type="text"
                  value={draftNames[idx] || ''}
                  onChange={(e) => {
                    const next = [...draftNames];
                    next[idx] = e.target.value;
                    setDraftNames(next);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setEditingNames(false)}
              className="px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancelar
            </button>
            <button
              onClick={handleSaveNames}
              disabled={savingNames}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              Guardar
            </button>
          </div>
        </div>
      )}

      {/* Tarjetas de resumen por sector */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {config.sectores.map((s) => (
          <button
            key={s.id}
            onClick={() => setFilterSector(s.id)}
            className={`text-left p-4 rounded-2xl border transition-all ${
              filterSector === s.id
                ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500'
                : 'border-slate-200 bg-white hover:border-slate-300'
            }`}
          >
            <p className="text-xs font-medium text-slate-500">{s.nombre}</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{countsBySector[s.id] || 0}</p>
            <p className="text-xs text-slate-500 mt-0.5">productos</p>
          </button>
        ))}
        <button
          onClick={() => setFilterSector('sin_ubicacion')}
          className={`text-left p-4 rounded-2xl border transition-all ${
            filterSector === 'sin_ubicacion'
              ? 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-500'
              : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <p className="text-xs font-medium text-amber-700">Sin ubicación</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{countsBySector.sin_ubicacion}</p>
          <p className="text-xs text-slate-500 mt-0.5">por asignar</p>
        </button>
      </div>

      {/* Buscador y acción masiva */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar producto por nombre, código o categoría..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>
          <button
            onClick={() => setFilterSector('all')}
            className={`px-3 py-2 rounded-xl text-sm font-medium border ${
              filterSector === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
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
            <div className="flex items-center gap-2">
              <select
                value={bulkTarget}
                onChange={(e) => setBulkTarget(e.target.value as SectorId)}
                className="px-3 py-1.5 rounded-lg border border-indigo-300 bg-white text-sm"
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
                className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
              >
                {savingBulk ? 'Asignando...' : 'Asignar selección'}
              </button>
            </div>
          </div>
        )}

        <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
          {filtered.slice(0, 150).map((p) => {
            const isSelected = selectedIds.includes(p.id);
            return (
              <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    onClick={() => toggleSelect(p.id)}
                    className="text-slate-400 hover:text-indigo-600 shrink-0"
                    aria-label="Seleccionar producto"
                  >
                    {isSelected ? <CheckSquare className="w-5 h-5 text-indigo-600" /> : <Square className="w-5 h-5" />}
                  </button>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{p.nombre}</p>
                    <p className="text-xs text-slate-500">
                      {p.marca ? <span className="font-semibold text-indigo-700">{p.marca}</span> : <span>Sin marca</span>}
                      {' · '}{p.codigo || 'Sin código'} · Stock: <span className="font-semibold text-slate-700">{p.cantidad}</span>
                    </p>
                  </div>
                </div>
                <select
                  value={p.sector || ''}
                  onChange={(e) => handleSingleAssign(p.id, e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 shrink-0"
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
