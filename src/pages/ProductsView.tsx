import React, { useState, useMemo } from 'react';
import { Producto } from '@/types/product';
import { SearchEngine } from '@/search/searchEngine';
import { extractUniqueBrands, normalizeBrandKey } from '@/utils/brand';
import { ProductTable } from '@/components/products/ProductTable';
import { ProductCard } from '@/components/products/ProductCard';
import { Button } from '@/components/common/Button';
import { Search, Plus, Download, X } from 'lucide-react';

type StockFilter = 'all' | 'low' | 'availableLow' | 'critical' | 'archived';

interface ProductsViewProps {
  products: Producto[];
  initialCategory?: string;
  initialStockFilter?: StockFilter;
  onAddProduct: () => void;
  onEditProduct: (p: Producto) => void;
  onAdjustProduct: (p: Producto) => void;
  onDeleteProduct: (p: Producto) => void;
  onRestoreProduct?: (p: Producto) => void;
  onViewHistory: (p: Producto) => void;
  onViewDetail: (p: Producto) => void;
}

export const ProductsView: React.FC<ProductsViewProps> = ({
  products,
  initialCategory = '',
  initialStockFilter = 'all',
  onAddProduct,
  onEditProduct,
  onAdjustProduct,
  onDeleteProduct,
  onRestoreProduct,
  onViewHistory,
  onViewDetail,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedBrand, setSelectedBrand] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>(initialStockFilter);
  const [sortField, setSortField] = useState<'nombre' | 'cantidad' | 'codigo'>('nombre');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Categorías únicas ordenadas alfabéticamente
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.categoria && p.categoria.trim()) set.add(p.categoria.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [products]);

  // Marcas únicas normalizadas en memoria (0 lecturas extra a Firestore)
  const brands = useMemo(() => extractUniqueBrands(products), [products]);

  const activeCount = useMemo(() => products.filter((p) => !p.archivado).length, [products]);
  const archivedCount = useMemo(() => products.filter((p) => p.archivado === true).length, [products]);

  // Filtrado y búsqueda íntegra sin límites artificiales
  const filteredProducts = useMemo(() => {
    let result = stockFilter === 'archived'
      ? products.filter((p) => p.archivado === true)
      : products.filter((p) => !p.archivado);

    // 1. Filtro por categoría (se aplica primero para acotar el universo)
    if (selectedCategory) {
      result = result.filter((p) => p.categoria?.trim() === selectedCategory);
    }

    // 1b. Filtro por marca normalizada
    if (selectedBrand === '__sin_marca__') {
      result = result.filter((p) => !normalizeBrandKey(p.marca));
    } else if (selectedBrand) {
      result = result.filter((p) => normalizeBrandKey(p.marca) === selectedBrand);
    }

    // 2. Filtro por nivel de stock
    if (stockFilter === 'availableLow') {
      result = result.filter((p) => !p.unificadoEnId && SearchEngine.getStockStatus(p.cantidad, p.stockMinimo).level === 'low');
    } else if (stockFilter === 'low') {
      result = result.filter((p) => (p.cantidad || 0) < (p.stockMinimo || 5));
    } else if (stockFilter === 'critical') {
      result = result.filter((p) => (p.cantidad || 0) <= 0);
    }

    // 3. Filtro por búsqueda de texto ponderada (sin límite artificial: garantiza accesibilidad total de cualquier producto del catálogo)
    if (search.trim()) {
      result = SearchEngine.performLocalSearch(result, search);
    } else {
      // Ordenamiento manual si no hay búsqueda activa (si hay búsqueda, SearchEngine ya calculó relevancia por score)
      result = [...result].sort((a, b) => {
        let cmp = 0;
        if (sortField === 'nombre') {
          cmp = (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' });
        } else if (sortField === 'cantidad') {
          cmp = (a.cantidad || 0) - (b.cantidad || 0);
        } else if (sortField === 'codigo') {
          cmp = (a.codigo || '').localeCompare(b.codigo || '', 'es');
        }
        return sortOrder === 'asc' ? cmp : -cmp;
      });
    }

    return result;
  }, [products, search, selectedCategory, selectedBrand, stockFilter, sortField, sortOrder]);

  const handleSort = (field: 'nombre' | 'cantidad' | 'codigo') => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  // H-UX-06: Formato de fecha con zona horaria de Buenos Aires para el archivo CSV
  const exportToCSV = () => {
    if (products.length === 0) return;
    let csv = 'Código,Nombre,Cantidad,Stock Mínimo,Ubicación,Marca,Categoría,Estado\n';
    products.forEach((p) => {
      const estado = (p.cantidad || 0) < (p.stockMinimo || 5) ? 'Bajo Stock' : 'OK';
      csv += `"${p.codigo || ''}","${(p.nombre || '').replace(/"/g, '""')}",${p.cantidad || 0},${p.stockMinimo || 5},"${p.ubicacion || ''}","${p.marca || ''}","${p.categoria || ''}","${estado}"\n`;
    });

    const nowBsAs = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'America/Argentina/Buenos_Aires',
    }).format(new Date());

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stock_${nowBsAs}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const lowSelected = stockFilter === 'low' || stockFilter === 'availableLow';
  const filters = [
    { id: 'all', title: `Todos (${activeCount})`, active: 'bg-indigo-600 border-indigo-600 text-white' },
    { id: 'low', title: 'Stock bajo', active: 'bg-amber-100 border-amber-300 text-amber-950' },
    { id: 'critical', title: 'Sin stock', active: 'bg-rose-100 border-rose-300 text-rose-900' },
    { id: 'archived', title: `Archivados (${archivedCount})`, active: 'bg-slate-700 border-slate-700 text-white' },
  ] as const;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className="afm-panel space-y-3" aria-label="Buscar y filtrar inventario">
        <div className="afm-toolbar">
          <div className="relative min-w-0 flex-1 basis-72">
            <input
              type="search"
              aria-label="Buscar producto por nombre, código o marca"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, código, marca..."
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

          <div className="grid grid-cols-[auto_1fr] gap-2 w-full sm:w-auto">
            <Button variant="outline" onClick={exportToCSV} icon={<Download className="w-4 h-4 shrink-0" />}
              title="Exportar inventario completo a CSV" aria-label="Exportar inventario completo a CSV">
              Exportar
            </Button>
            <Button onClick={onAddProduct} icon={<Plus className="w-4 h-4 shrink-0" />} aria-label="Crear nuevo producto">
              Nuevo producto
            </Button>
          </div>
        </div>

        <div className="afm-filter-row" role="group" aria-label="Estado del inventario">
          {filters.map(({ id, title, active }) => {
            if (id === 'archived' && !archivedCount && stockFilter !== 'archived') return null;
            const selected = id === 'low' ? lowSelected : stockFilter === id;
            return (
              <button key={id} onClick={() => setStockFilter(id)} aria-pressed={selected}
                className={`min-h-11 px-3 rounded-xl border text-xs font-semibold transition-colors ${selected ? active : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50'}`}>
                {title}
              </button>
            );
          })}
          {lowSelected && (
            <label className="flex items-center gap-2 min-h-11 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" className="h-5 w-5 accent-indigo-600" checked={stockFilter === 'low'}
                onChange={(event) => setStockFilter(event.target.checked ? 'low' : 'availableLow')} />
              Incluir productos sin stock
            </label>
          )}
        </div>
        <div className="afm-filter-row border-t border-slate-100 pt-3">
          <select aria-label="Filtrar por marca" value={selectedBrand} onChange={(e) => setSelectedBrand(e.target.value)}
            className="min-w-0 max-w-full min-h-11 px-3 rounded-xl text-sm font-semibold border bg-white text-slate-700 border-slate-200">
            <option value="">Todas las marcas</option>
            {brands.map((b) => <option key={b.key} value={b.key}>{b.label} ({b.count})</option>)}
            <option value="__sin_marca__">Sin marca</option>
          </select>
          {categories.length > 5 ? (
            <select aria-label="Filtrar por categoría" value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)}
              className="min-w-0 max-w-full min-h-11 px-3 rounded-xl text-sm font-semibold border bg-white text-slate-700 border-slate-200">
              <option value="">Todas las categorías</option>
              {categories.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
            </select>
          ) : categories.map((cat) => (
            <button key={cat} aria-pressed={selectedCategory === cat}
              onClick={() => setSelectedCategory(selectedCategory === cat ? '' : cat)}
              className={`min-h-11 max-w-full [overflow-wrap:anywhere] px-3 border rounded-xl text-xs font-semibold ${selectedCategory === cat
                ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}>
              {cat}
            </button>
          ))}
          {(selectedBrand || selectedCategory) && (
            <button onClick={() => { setSelectedBrand(''); setSelectedCategory(''); }}
              className="flex items-center gap-1 text-sm text-indigo-700 font-semibold min-h-11">
              <X className="h-4 w-4" /> Limpiar marca y categoría
            </button>
          )}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-slate-600 font-semibold px-1" aria-live="polite" aria-atomic="true">
          Mostrando {filteredProducts.length} producto{filteredProducts.length !== 1 ? 's' : ''}
        </div>
        {!search.trim() && (
          <select aria-label="Ordenar productos" value={`${sortField}-${sortOrder}`}
            onChange={(e) => {
              const [field, order] = e.target.value.split('-');
              setSortField(field as typeof sortField);
              setSortOrder(order as typeof sortOrder);
            }}
            className="xl:hidden min-h-11 max-w-full rounded-xl bg-white border border-slate-200 px-2 text-sm text-slate-700">
            <option value="nombre-asc">Nombre A–Z</option>
            <option value="nombre-desc">Nombre Z–A</option>
            <option value="codigo-asc">Código A–Z</option>
            <option value="codigo-desc">Código Z–A</option>
            <option value="cantidad-asc">Menor stock</option>
            <option value="cantidad-desc">Mayor stock</option>
          </select>
        )}
      </div>

      {/* Resultados: Tabla en Desktop y Cards en Móvil */}
      {filteredProducts.length === 0 ? (
        <div className="afm-panel py-10 border border-dashed border-slate-200 text-center flex flex-col items-center gap-2">
          <Search className="w-8 h-8 text-slate-300" />
          <h4 className="text-sm font-semibold text-slate-800">No se encontraron artículos</h4>
          <p className="text-xs text-slate-500 font-medium">
            Probá ajustando los términos de búsqueda o limpiando los filtros seleccionados.
          </p>
        </div>
      ) : (
        <>
          <div className="hidden xl:block">
            <ProductTable
              products={filteredProducts}
              searchQuery={search}
              sortField={sortField}
              sortOrder={sortOrder}
              onSort={handleSort}
              onAdjust={onAdjustProduct}
              onEdit={onEditProduct}
              onDelete={onDeleteProduct}
              onRestore={onRestoreProduct}
              onViewHistory={onViewHistory}
              onViewDetail={onViewDetail}
            />
          </div>

          <div className="xl:hidden grid gap-3 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
            {filteredProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                searchQuery={search}
                onAdjust={onAdjustProduct}
                onEdit={onEditProduct}
                onDelete={onDeleteProduct}
                onRestore={onRestoreProduct}
                onViewHistory={onViewHistory}
                onViewDetail={onViewDetail}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
