import React from 'react';
import { Producto, StockStatus } from '@/types/product';

interface IndexedProduct {
  nombre: string;
  nombreNorm: string;
  sku: string;
  skuNorm: string;
  cb: string;
  cbNorm: string;
  brand: string;
  brandNorm: string;
  searchString: string;
  searchStringNorm: string;
  searchStringCollapsed: string;
  searchStringCollapsedNorm: string;
  nameWordsNorm: string[];
  nameBrandWordsNorm: string[];
}

const productIndexCache = new WeakMap<Producto, IndexedProduct>();

function normalizeTextFast(str: string | null | undefined): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function getIndexedProduct(prod: Producto): IndexedProduct {
  const cached = productIndexCache.get(prod);
  if (cached) return cached;

  const nombre = (prod.nombre || '').toLowerCase();
  const sku = (prod.codigo || prod.sku || '').toLowerCase();
  const cb = (prod.codigo_barra || prod.codigo || '').toLowerCase();
  const brand = (prod.marca || '').toLowerCase();
  const cat = (prod.categoria || '').toLowerCase();
  const aliases = (prod.aliases || []).join(' ').toLowerCase();
  const altCodes = (prod.codigosAlternativos || []).join(' ').toLowerCase();

  const nombreNorm = normalizeTextFast(nombre);
  const skuNorm = normalizeTextFast(sku);
  const cbNorm = normalizeTextFast(cb);
  const brandNorm = normalizeTextFast(brand).trim();

  const searchString = `${nombre} ${sku} ${cb} ${brand} ${cat} ${aliases} ${altCodes}`;
  const searchStringNorm = normalizeTextFast(searchString);
  const searchStringCollapsed = searchString.replace(/\s+/g, '');
  const searchStringCollapsedNorm = searchStringNorm.replace(/\s+/g, '');

  const nameWordsNorm = nombreNorm.split(/\s+/).filter(Boolean);
  const brandWordsNorm = brandNorm ? brandNorm.split(/\s+/).filter(Boolean) : [];
  const nameBrandWordsNorm = brandWordsNorm.length
    ? [...nameWordsNorm, ...brandWordsNorm]
    : nameWordsNorm;

  const entry: IndexedProduct = {
    nombre,
    nombreNorm,
    sku,
    skuNorm,
    cb,
    cbNorm,
    brand,
    brandNorm,
    searchString,
    searchStringNorm,
    searchStringCollapsed,
    searchStringCollapsedNorm,
    nameWordsNorm,
    nameBrandWordsNorm,
  };
  productIndexCache.set(prod, entry);
  return entry;
}

export const SearchEngine = {
  /**
   * Normaliza un texto removiendo acentos y pasando a minúsculas
   */
  normalizeText(str: string | null | undefined): string {
    return normalizeTextFast(str);
  },

  /**
   * Distancia de Levenshtein con 2 filas (O(min(m,n)) memoria) y corte temprano opcional
   */
  levenshtein(a: string, b: string, maxDist?: number): number {
    if (!a || !b) return (a || b || '').length;
    const lenA = a.length;
    const lenB = b.length;
    if (lenA === 0) return lenB;
    if (lenB === 0) return lenA;
    if (maxDist !== undefined && Math.abs(lenA - lenB) > maxDist) return maxDist + 1;

    let prev = new Array<number>(lenA + 1);
    let curr = new Array<number>(lenA + 1);
    for (let j = 0; j <= lenA; j++) prev[j] = j;

    for (let i = 1; i <= lenB; i++) {
      curr[0] = i;
      const bChar = b.charCodeAt(i - 1);
      let rowMin = i;
      for (let j = 1; j <= lenA; j++) {
        const cost = bChar === a.charCodeAt(j - 1) ? 0 : 1;
        const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        curr[j] = val;
        if (val < rowMin) rowMin = val;
      }
      if (maxDist !== undefined && rowMin > maxDist) return maxDist + 1;
      const tmp = prev;
      prev = curr;
      curr = tmp;
    }
    return prev[lenA];
  },

  /**
   * Búsqueda sobre colección en memoria con índice cacheado por WeakMap y ponderación de relevancia.
   * Si no se especifica `options.limit`, devuelve TODOS los productos coincidentes sin truncamiento.
   */
  performLocalSearch(items: Producto[], query: string, options: { limit?: number } = {}): Producto[] {
    const { limit } = options;

    if (!query || query.trim() === '') {
      const sorted = [...items].sort((a, b) =>
        (a.nombre || '').trim().localeCompare((b.nombre || '').trim(), 'es', { sensitivity: 'base' })
      );
      return typeof limit === 'number' && limit > 0 ? sorted.slice(0, limit) : sorted;
    }

    const term = query.trim().toLowerCase();
    const termNorm = normalizeTextFast(term);
    const keywords = term.split(/\s+/).filter((k) => k.length > 0);
    const keywordsNorm = keywords.map((k) => normalizeTextFast(k));

    if (keywords.length === 0) return items;

    const kwCount = keywords.length;
    const scoredResults: { item: Producto; score: number }[] = [];

    for (let pIdx = 0; pIdx < items.length; pIdx++) {
      const prod = items[pIdx];
      const idxProd = getIndexedProduct(prod);

      let containsAll = true;
      for (let idx = 0; idx < kwCount; idx++) {
        const kwLower = keywords[idx];
        const kwNorm = keywordsNorm[idx];

        if (
          idxProd.searchString.includes(kwLower) ||
          idxProd.searchStringNorm.includes(kwNorm) ||
          idxProd.searchStringCollapsed.includes(kwLower) ||
          idxProd.searchStringCollapsedNorm.includes(kwNorm)
        ) {
          continue;
        }

        if (kwLower.length > 4 || kwNorm.length > 4) {
          let fuzzyHit = false;
          const words = idxProd.nameBrandWordsNorm;
          for (let wIdx = 0; wIdx < words.length; wIdx++) {
            if (this.levenshtein(kwNorm, words[wIdx], 1) <= 1) {
              fuzzyHit = true;
              break;
            }
          }
          if (fuzzyHit) continue;
        }

        containsAll = false;
        break;
      }

      if (!containsAll) continue;

      let score = 0;
      if (idxProd.sku === term || idxProd.cb === term || idxProd.skuNorm === termNorm) score += 5000;
      if (idxProd.nombre === term || idxProd.nombreNorm === termNorm) score += 2000;
      if (idxProd.brandNorm && idxProd.brandNorm === termNorm) score += 1200;

      for (let idx = 0; idx < kwCount; idx++) {
        const kwLower = keywords[idx];
        const kwNorm = keywordsNorm[idx];

        if (idxProd.sku.includes(kwLower) || idxProd.skuNorm.includes(kwNorm)) score += 500;
        if (idxProd.cb.includes(kwLower) || idxProd.cbNorm.includes(kwNorm)) score += 400;

        if (idxProd.nombre.startsWith(kwLower) || idxProd.nombreNorm.startsWith(kwNorm)) score += 300;
        else if (idxProd.nombre.includes(kwLower) || idxProd.nombreNorm.includes(kwNorm)) score += 100;

        if (idxProd.brandNorm) {
          if (idxProd.brandNorm === kwNorm) score += 350;
          else if (idxProd.brandNorm.startsWith(kwNorm)) score += 200;
          else if (idxProd.brand.includes(kwLower) || idxProd.brandNorm.includes(kwNorm)) score += 120;
        }

        if (
          (idxProd.searchStringCollapsed.includes(kwLower) ||
            idxProd.searchStringCollapsedNorm.includes(kwNorm)) &&
          !idxProd.searchString.includes(kwLower) &&
          !idxProd.searchStringNorm.includes(kwNorm)
        ) {
          score += 80;
        }

        if (kwNorm.length > 3) {
          const maxD = kwNorm.length > 5 ? 2 : 1;
          const wordsInName = idxProd.nameWordsNorm;
          for (let wIdx = 0; wIdx < wordsInName.length; wIdx++) {
            const distance = this.levenshtein(kwNorm, wordsInName[wIdx], maxD);
            if (distance === 1) score += 80;
            else if (distance === 2 && kwNorm.length > 5) score += 30;
          }
        }
      }

      if ((prod.cantidad || 0) > 0) score += 10;

      scoredResults.push({ item: prod, score });
    }

    scoredResults.sort((a, b) => b.score - a.score);

    return typeof limit === 'number' && limit > 0
      ? scoredResults.slice(0, limit).map((s) => s.item)
      : scoredResults.map((s) => s.item);
  },

  /**
   * Resalta palabras clave devolviendo React Nodes seguros (inmune a XSS)
   */
  highlightReact(
    text: string | null | undefined,
    query: string,
    highlightClass = 'bg-amber-100 text-amber-900 font-semibold px-0.5 rounded'
  ): React.ReactNode {
    if (!text) return '';
    if (!query || !query.trim()) return text;

    const keywords = query
      .trim()
      .split(/\s+/)
      .filter((k) => k.length > 0)
      .sort((a, b) => b.length - a.length);

    if (keywords.length === 0) return text;

    const accentMap: Record<string, string> = {
      a: '[aáàäâ]',
      e: '[eéèëê]',
      i: '[iíìïî]',
      o: '[oóòöô]',
      u: '[uúùüû]',
      n: '[nñ]',
      á: '[aáàäâ]',
      é: '[eéèëê]',
      í: '[iíìïî]',
      ó: '[oóòöô]',
      ú: '[uúùüû]',
      ñ: '[nñ]',
    };

    const patternParts = keywords.map((kw) => {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return escaped
        .split('')
        .map((char) => {
          const lower = char.toLowerCase();
          return accentMap[lower] || char;
        })
        .join('');
    });

    const regex = new RegExp(`(${patternParts.join('|')})`, 'gi');
    const parts = text.split(regex);

    return parts.map((part, i) => {
      if (regex.test(part)) {
        return React.createElement('mark', { key: i, className: highlightClass }, part);
      }
      return part;
    });
  },

  /**
   * Determina el estado del stock según la cantidad y el mínimo configurado
   */
  getStockStatus(cantidad: number | undefined | null, stockMinimo: number = 5): StockStatus {
    const cant = typeof cantidad === 'number' ? cantidad : Number(cantidad) || 0;
    const min = typeof stockMinimo === 'number' ? stockMinimo : Number(stockMinimo) || 5;

    if (cant <= 0) {
      return {
        level: 'critical',
        label: 'Sin Stock',
        colorClass: 'text-red-600',
        badgeClass: 'bg-red-50 text-red-700 border-red-200',
      };
    }
    if (cant < min) {
      return {
        level: 'low',
        label: 'Stock Bajo',
        colorClass: 'text-amber-600',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      };
    }
    return {
      level: 'ok',
      label: 'Disponible',
      colorClass: 'text-emerald-600',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  },
};
