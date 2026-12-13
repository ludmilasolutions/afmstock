import { Producto } from '@/types/product';
import { SearchEngine } from './searchEngine';

export type DuplicateLevel = 'exact' | 'high' | 'possible';

export interface DuplicateMatch {
  product: Producto;
  level: DuplicateLevel;
  score: number;
  reasons: string[];
}

export interface DuplicateGroup {
  id: string;
  level: DuplicateLevel;
  score: number;
  reasons: string[];
  products: [Producto, Producto];
}

const HARDWARE_SYNONYMS: Record<string, string> = {
  autoperf: 'autoperforante',
  autoperforantes: 'autoperforante',
  destorn: 'destornillador',
  destornilladores: 'destornillador',
  galv: 'galvanizado',
  galvanizada: 'galvanizado',
  galvanizados: 'galvanizado',
  inox: 'inoxidable',
  inoxidables: 'inoxidable',
  aisl: 'aisladora',
  elec: 'electrico',
  pulg: 'pulgadas',
  pulgada: 'pulgadas',
  mts: 'm',
  mt: 'm',
  metros: 'm',
  metro: 'm',
  mm: 'mm',
  cm: 'cm',
  tornillos: 'tornillo',
  tuercas: 'tuerca',
  arandelas: 'arandela',
  bulones: 'bulon',
  clavos: 'clavo',
  mechas: 'mecha',
  canos: 'cano',
  cintas: 'cinta',
  cajas: 'caja',
  llaves: 'llave',
  pinzas: 'pinza',
  discos: 'disco',
  pinceles: 'pincel',
  rodillos: 'rodillo',
};

const STOP_WORDS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'para', 'con', 'en', 'x', 'por', 'un', 'una']);

/**
 * Normaliza un texto con reglas específicas de vocabulario de ferretería:
 * quita acentos, símbolo Ø, une/separa medidas (8 mm -> 8mm), expande abreviaturas y singulariza.
 */
export function normalizeHardwareName(raw: string | null | undefined): string {
  if (!raw) return '';
  let text = SearchEngine.normalizeText(raw)
    .replace(/[øØ]/g, ' ')
    .replace(/["'”″]/g, ' ')
    .replace(/(\d+)\s*(mm|cm|m|ml|lt|l|kg|gr|g|w|v|a)\b/g, '$1$2')
    .replace(/[^a-z0-9/.\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const tokens = text
    .split(' ')
    .filter((t) => t.length > 0 && !STOP_WORDS.has(t))
    .map((t) => {
      if (HARDWARE_SYNONYMS[t]) return HARDWARE_SYNONYMS[t];
      // Singularización básica para palabras > 4 letras terminadas en 's'
      if (t.length > 4 && t.endsWith('s') && !/\d/.test(t)) {
        return t.slice(0, -1);
      }
      return t;
    });

  return tokens.join(' ');
}

/**
 * Extrae tokens numéricos / medidas (ej: "8mm", "110", "1/2", "3/8") para detectar
 * si dos productos similares en nombre en realidad son de distinta medida.
 */
export function extractMeasures(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const norm = SearchEngine.normalizeText(raw)
    .replace(/[øØ]/g, ' ')
    .replace(/["'”″]/g, '')
    .replace(/(\d+)\s*(mm|cm|m|ml|lt|l|kg|gr|g|w|v|a)\b/g, '$1$2');
  const matches = norm.match(/\b\d+(?:[./]\d+)?(?:mm|cm|m|ml|lt|l|kg|gr|g|w|v|a)?\b/g) || [];
  // Normalizar "8mm" y "8" a su raíz numérica para comparar si son medidas contradictorias
  return Array.from(new Set(matches.map((m) => m.replace(/(mm|cm|m|ml|lt|l|kg|gr|g|w|v|a)$/, ''))));
}

function stripMeasureUnit(token: string): string {
  return token.replace(/^(\d+(?:[./]\d+)?)(mm|cm|m|ml|lt|l|kg|gr|g|w|v|a)$/, '$1');
}

function tokenSimilarity(tokensA: string[], tokensB: string[]): number {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  let matched = 0;
  for (const a of tokensA) {
    const aNum = stripMeasureUnit(a);
    const found = tokensB.some((b) => {
      if (a === b) return true;
      if (/\d/.test(aNum) && aNum === stripMeasureUnit(b)) return true;
      if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
      if (a.length >= 5 && b.length >= 5 && SearchEngine.levenshtein(a, b) <= 1) return true;
      return false;
    });
    if (found) matched++;
  }
  return (2 * matched) / (tokensA.length + tokensB.length);
}

export interface DuplicateCandidateInput {
  nombre: string;
  codigo?: string;
  marca?: string;
  categoria?: string;
  codigo_barra?: string;
}

/**
 * Compara un candidato contra un producto existente y devuelve coincidencia si supera el umbral.
 */
export function evaluateDuplicatePair(
  candidate: DuplicateCandidateInput,
  existing: Producto
): DuplicateMatch | null {
  const reasons: string[] = [];
  let score = 0;

  const candCode = SearchEngine.normalizeText(candidate.codigo).trim();
  const exCode = SearchEngine.normalizeText(existing.codigo || existing.sku).trim();
  const exAltCodes = (existing.codigosAlternativos || []).map((c) => SearchEngine.normalizeText(c).trim());

  // 1. Coincidencia exacta por código / SKU / código alternativo
  if (candCode && (candCode === exCode || exAltCodes.includes(candCode))) {
    reasons.push(`Código idéntico (${existing.codigo})`);
    return { product: existing, level: 'exact', score: 100, reasons };
  }

  const candBar = SearchEngine.normalizeText(candidate.codigo_barra).trim();
  const exBar = SearchEngine.normalizeText(existing.codigo_barra).trim();
  if (candBar && exBar && candBar === exBar) {
    reasons.push('Código de barras idéntico');
    return { product: existing, level: 'exact', score: 100, reasons };
  }

  // 2. Comparación de nombres normalizados (vocabulario de ferretería) y aliases
  const candNorm = normalizeHardwareName(candidate.nombre);
  if (!candNorm || candNorm.length < 3) return null;

  const namesToCompare = [existing.nombre, ...(existing.aliases || [])];
  let bestSim = 0;
  let exactNormMatch = false;

  const candTokens = candNorm.split(' ').filter(Boolean);

  for (const name of namesToCompare) {
    const exNorm = normalizeHardwareName(name);
    if (!exNorm) continue;
    if (candNorm === exNorm) {
      exactNormMatch = true;
      bestSim = 1;
      break;
    }
    const exTokens = exNorm.split(' ').filter(Boolean);
    const sim = tokenSimilarity(candTokens, exTokens);
    if (sim > bestSim) bestSim = sim;
  }

  // 3. Verificar contradicción de medidas (ej. Mecha 8mm vs Mecha 10mm NO son duplicados)
  const candMeasures = extractMeasures(candidate.nombre);
  const exMeasures = extractMeasures(existing.nombre);
  if (candMeasures.length > 0 && exMeasures.length > 0) {
    const hasSharedMeasure = candMeasures.some((m) => exMeasures.includes(m));
    if (!hasSharedMeasure) {
      // Medidas diferentes -> descartar como duplicado
      return null;
    }
  }

  // 4. Verificar contradicción explícita de marca
  // Dos productos con marcas diferentes (ej. CANDELA vs BRIGHT) NO son duplicados
  const candBrand = SearchEngine.normalizeText(candidate.marca).trim();
  const exBrand = SearchEngine.normalizeText(existing.marca).trim();
  const oneMissingBrand = (Boolean(candBrand) && !exBrand) || (!candBrand && Boolean(exBrand));

  if (candBrand && exBrand && candBrand !== exBrand) {
    return null;
  } else if (candBrand && exBrand && candBrand === exBrand) {
    score += 10;
    reasons.push(`Misma marca (${existing.marca})`);
  } else if (oneMissingBrand) {
    reasons.push('Uno de los productos no tiene marca registrada');
  }

  if (exactNormMatch) {
    reasons.unshift('Nombre equivalente (misma descripción normalizada)');
    if (oneMissingBrand) {
      return { product: existing, level: 'possible', score: 78, reasons };
    }
    return { product: existing, level: 'exact', score: 98, reasons };
  }

  if (bestSim >= 0.8) {
    score += Math.round(bestSim * 85);
    reasons.unshift('Alta similitud de nombre/medida');
  } else if (bestSim >= 0.6) {
    score += Math.round(bestSim * 80);
    reasons.unshift('Posible coincidencia de nombre');
  } else {
    return null;
  }

  const candCat = SearchEngine.normalizeText(candidate.categoria).trim();
  const exCat = SearchEngine.normalizeText(existing.categoria).trim();
  if (candCat && exCat && candCat === exCat) {
    score += 5;
    reasons.push(`Misma categoría (${existing.categoria})`);
  }

  const finalScore = Math.min(99, score);
  const level: DuplicateLevel = finalScore >= 85 ? 'high' : 'possible';
  return { product: existing, level, score: finalScore, reasons };
}

/**
 * Busca posibles duplicados en vivo durante la creación o edición de un producto.
 */
export function findPotentialDuplicates(
  candidate: DuplicateCandidateInput,
  catalog: Producto[],
  excludeProductId?: string,
  limit = 5
): DuplicateMatch[] {
  const matches: DuplicateMatch[] = [];
  for (const prod of catalog) {
    if (prod.id === excludeProductId) continue;
    if (prod.archivado || prod.unificadoEnId) continue;
    const match = evaluateDuplicatePair(candidate, prod);
    if (match) matches.push(match);
  }
  return matches.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function makePairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}__${idB}` : `${idB}__${idA}`;
}

/**
 * Analiza el catálogo completo y devuelve pares de posibles duplicados ordenados por severidad.
 */
export function analyzeCatalogDuplicates(
  catalog: Producto[],
  dismissedPairKeys: Set<string> = new Set()
): DuplicateGroup[] {
  const active = catalog.filter((p) => !p.archivado && !p.unificadoEnId);
  const groups: DuplicateGroup[] = [];

  for (let i = 0; i < active.length; i++) {
    const a = active[i];
    for (let j = i + 1; j < active.length; j++) {
      const b = active[j];
      const key = makePairKey(a.id, b.id);
      if (dismissedPairKeys.has(key)) continue;

      const match = evaluateDuplicatePair(
        {
          nombre: a.nombre,
          codigo: a.codigo,
          marca: a.marca,
          categoria: a.categoria,
          codigo_barra: a.codigo_barra,
        },
        b
      );

      if (match) {
        groups.push({
          id: key,
          level: match.level,
          score: match.score,
          reasons: match.reasons,
          products: [a, b],
        });
      }
    }
  }

  const levelOrder: Record<DuplicateLevel, number> = { exact: 3, high: 2, possible: 1 };
  return groups.sort((x, y) => levelOrder[y.level] - levelOrder[x.level] || y.score - x.score);
}
