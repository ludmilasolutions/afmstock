import React, { useState, useMemo } from 'react';
import { Movimiento } from '@/types/movement';
import { MovementTable } from '@/components/movements/MovementTable';
import { MovementCard } from '@/components/movements/MovementCard';
import { Button } from '@/components/common/Button';
import { Search, Plus, ArrowLeftRight, X } from 'lucide-react';

interface MovementsViewProps {
  movements: Movimiento[];
  onOpenNewMovement: () => void;
  onRevertMovement: (m: Movimiento) => void;
}

export const MovementsView: React.FC<MovementsViewProps> = ({
  movements,
  onOpenNewMovement,
  onRevertMovement,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  const filteredMovements = useMemo(() => {
    return movements.filter((m) => {
      const matchSearch =
        !search.trim() ||
        (m.productoNombre || '').toLowerCase().includes(search.toLowerCase()) ||
        (m.nota || '').toLowerCase().includes(search.toLowerCase());

      const matchType = typeFilter === 'all' || m.tipo === typeFilter;

      return matchSearch && matchType;
    });
  }, [movements, search, typeFilter]);

  const filters = [
    { type: 'all', label: `Todos (${movements.length})`, active: 'bg-indigo-600 border-indigo-600 text-white' },
    { type: 'entrada', label: 'Entradas', active: 'bg-emerald-100 border-emerald-300 text-emerald-900' },
    { type: 'salida', label: 'Salidas', active: 'bg-rose-100 border-rose-300 text-rose-900' },
    { type: 'creacion', label: 'Altas iniciales', active: 'bg-indigo-100 border-indigo-300 text-indigo-900' },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className="afm-panel space-y-3" aria-label="Buscar y filtrar movimientos">
        <div className="afm-toolbar">
          <div className="relative min-w-0 flex-1 basis-72">
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
              aria-label="Buscar movimiento por producto o nota"
              placeholder="Buscar por producto o nota..."
              className="w-full min-h-12 bg-white rounded-xl border border-indigo-300 pl-10 pr-10 text-base placeholder:text-slate-500 placeholder:text-xs sm:placeholder:text-sm focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600 [&::-webkit-search-cancel-button]:hidden"
            />
            <Search className="w-5 h-5 text-indigo-600 absolute left-3 top-3.5 pointer-events-none" />
            {search && (
              <button onClick={() => setSearch('')} aria-label="Limpiar búsqueda"
                className="absolute top-0 right-0 h-full w-11 grid place-items-center rounded-xl text-slate-600 hover:bg-indigo-50">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <Button onClick={onOpenNewMovement} icon={<Plus className="w-4 h-4" />}
            className="w-full sm:w-auto" aria-label="Registrar nuevo movimiento de stock">
            Nuevo movimiento
          </Button>
        </div>
        <div className="afm-filter-row" role="group" aria-label="Tipo de movimiento">
          {filters.map(({ type, label, active }) => (
            <button key={type} aria-pressed={typeFilter === type} onClick={() => setTypeFilter(type)}
              className={`min-h-11 px-3 rounded-xl border text-xs font-semibold transition-colors ${typeFilter === type ? active : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'}`}>
              {label}
            </button>
          ))}
        </div>
      </section>

      <div className="text-sm text-slate-600 font-semibold px-1" aria-live="polite" aria-atomic="true">
        Mostrando {filteredMovements.length} movimiento{filteredMovements.length !== 1 ? 's' : ''}
      </div>

      {/* Lista */}
      {filteredMovements.length === 0 ? (
        <div className="afm-panel py-10 border border-dashed border-slate-200 text-center flex flex-col items-center gap-2">
          <ArrowLeftRight className="w-8 h-8 text-slate-300" />
          <h4 className="text-sm font-semibold text-slate-800">Sin movimientos registrados</h4>
          <p className="text-xs text-slate-500 font-medium">
            No se encontraron movimientos con los filtros seleccionados.
          </p>
        </div>
      ) : (
        <>
          <div className="hidden xl:block">
            <MovementTable movements={filteredMovements} onRevert={onRevertMovement} />
          </div>

          <div className="xl:hidden grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
            {filteredMovements.map((m) => (
              <MovementCard key={m.id} movement={m} onRevert={onRevertMovement} />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
