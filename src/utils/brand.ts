/**
 * Normaliza una marca para comparaciones y agrupación en filtros (sin mutar Firestore).
 * Ej: "  CANDELA  " -> "candela"
 */
export function normalizeBrandKey(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Formatea visualmente una marca de forma consistente (Title Case / siglas cortas preservadas).
 * Ej: "  candela  " -> "Candela", "3m" -> "3M", "" -> ""
 */
export function formatBrandLabel(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => {
      if (word.length <= 2) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Extrae lista única y ordenada de marcas normalizadas desde el catálogo en memoria (0 lecturas Firestore).
 */
export function extractUniqueBrands(products: Array<{ marca?: string | null }>): Array<{ key: string; label: string; count: number }> {
  const map = new Map<string, { label: string; count: number }>();
  for (const p of products) {
    const key = normalizeBrandKey(p.marca);
    if (!key) continue;
    const prev = map.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      map.set(key, { label: formatBrandLabel(p.marca), count: 1 });
    }
  }
  return Array.from(map.entries())
    .map(([key, val]) => ({ key, label: val.label, count: val.count }))
    .sort((a, b) => a.label.localeCompare(b.label, 'es'));
}
