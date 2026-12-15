# AFM STOCK v4.3.0 — Rendimiento Antes vs Después (`PERFORMANCE_BEFORE_AFTER.md`)

Todas las mediciones fueron ejecutadas localmente sobre el repositorio `D:\stockafm` antes (v4.2.0, commit `97582dc`) y después (v4.3.0, rama `feature/supabase-native-v43`). Ningún valor fue estimado ni inventado.

## 1. Tamaño del Bundle de Producción (`vite build`)

| Artefacto / Métrica | v4.2.0 (Antes) | v4.3.0 (Después) | Diferencia |
| :--- | ---: | ---: | ---: |
| Chunk `firebase-*.js` | 561.57 kB (132.73 kB gzip) | **0 kB (eliminado)** | **-561.57 kB (-100%)** |
| Chunk `index-*.js` (app core) | 218.26 kB (61.83 kB gzip) | **167.17 kB (44.17 kB gzip)** | **-51.09 kB (-23.4% raw / -28.6% gzip)** |
| Chunk `supabase-*.js` | (incluido en `index`) | **232.04 kB (60.57 kB gzip)** | Separado en chunk cacheable |
| Chunk `vendor-*.js` (`react`, `react-dom`) | 133.93 kB (43.12 kB gzip) | 133.93 kB (43.12 kB gzip) | 0 kB |
| Chunk `icons-*.js` (`lucide-react`) | 41.21 kB (9.55 kB gzip) | 41.21 kB (9.55 kB gzip) | 0 kB |
| **Total JS inicial crítico** | **954.97 kB (247.23 kB gzip)** | **574.35 kB (157.41 kB gzip)** | **-380.62 kB (-39.9% raw / -36.3% gzip)** |
| CSS `index-*.css` | 67.05 kB (12.63 kB gzip) | 67.06 kB (12.66 kB gzip) | +0.01 kB |
| `ThermalReceiptModal` (`qrcode`) | Eager en `index` | **Lazy chunk 30.36 kB (11.95 kB gzip)** | Solo se descarga al imprimir |
| `PracticeSandboxModal` | Eager en `index` | **Lazy chunk 9.22 kB (2.85 kB gzip)** | Solo se descarga al practicar |
| `ProductHistoryModal` | Eager en `index` | **Lazy chunk 8.11 kB (2.59 kB gzip)** | Solo se descarga al abrir historial |
| Dependencias npm (`node_modules`) | +74 paquetes (`firebase`) | **-74 paquetes removidos** | `npm audit --omit=dev`: **0 vulnerabilidades** |

## 2. Benchmark del Motor de Búsqueda (`SearchEngine.performLocalSearch`)

Ejecutado con Node v24.14.1 sobre 5 consultas combinadas reales (`lampara 7w fria candela`, `mecha 8mm bosch`, `PRD-00420`, `tornilo autoperf`, `cable 2.5 sica`) × 3 rondas (15 búsquedas por tamaño de catálogo), tras 1 warmup.

| Tamaño del Catálogo | v4.2.0 Promedio (Máx) | v4.3.0 Promedio (Máx) | Aceleración |
| :--- | ---: | ---: | ---: |
| **551 productos** (actual) | 13.84 ms (17.13 ms) | **1.66 ms (3.32 ms)** | **8.3× más rápido** |
| **1.000 productos** | 22.20 ms (27.57 ms) | **1.85 ms (3.31 ms)** | **12.0× más rápido** |
| **5.000 productos** | 108.09 ms (127.35 ms) | **12.99 ms (26.77 ms)** | **8.3× más rápido** |
| **10.000 productos** | 240.06 ms (316.25 ms) | **19.36 ms (29.20 ms)** | **12.4× más rápido** |
| **20.000 productos** | 499.91 ms (601.18 ms) | **38.80 ms (57.09 ms)** | **12.9× más rápido** |

### Optimizaciones aplicadas en `src/search/searchEngine.ts`
- **Índice cacheado en memoria con `WeakMap<Producto, IndexedProduct>`:** normalización NFD, minúsculas, colapso de espacios y tokenización calculados una sola vez por referencia de objeto.
- **Levenshtein de 2 filas con corte temprano (`maxDist`):** elimina la asignación de matrices 2D y descarta palabras con diferencia de longitud mayor a `maxDist` antes de iterar.
- **Sin cambios de relevancia:** los 11 tests de `src/search/searchEngine.test.ts` pasan sin alteraciones.

## 3. Eficiencia de Consultas y Consumo Supabase Plan Free (USD 0)
- **Productos:** 1 carga inicial + 1 canal Realtime (`afm-productos-rt`) que actualiza incrementalmente solo la fila afectada (`INSERT`/`UPDATE`/`DELETE`), sin re-descargar los 551 productos.
- **Movimientos:** paginación por cursor temporal (`created_at < beforeIso`, bloques de 250) activada nativamente en `useMovimientos.ts`.
- **Ingreso directo múltiple:** 1 sola llamada RPC (`rpc_confirm_multi_direct_income`) para hasta 50 productos en lugar de hasta 50 llamadas HTTP secuenciales.
- **Cero lecturas a Firebase/Firestore** desde el frontend.
