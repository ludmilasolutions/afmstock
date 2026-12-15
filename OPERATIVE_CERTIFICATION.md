# AFM STOCK v4.3.1 — Certificación Operativa y de Estabilidad (`OPERATIVE_CERTIFICATION.md`)

**Criterio estricto de veracidad:** Cada verificación se clasifica únicamente como `PASS`, `FAIL`, `BLOCKED` o `NOT TESTED` según evidencia ejecutada y comprobable.

## 1. Matriz Final de Certificación (`v4.3.1` · `d8d53b7`)

| # | Verificación | Estado | Evidencia Real y Alcance |
| :-: | :--- | :---: | :--- |
| 1 | Explicación reducción Vitest `96 → 93` (y `95` en `v4.3.1`) | **PASS** | Diferencia auditada por nombre exacto (ver Sección 2). Sin pérdida de cobertura funcional. |
| 2a | Transacciones, locks y 21 RPC ACLs (PGlite 1 conexión) | **PASS** | `npm run test:pglite` + `scripts/simulate-workday-pglite.mjs` (`135` ops, `216` movimientos, `100%` reconciliación). |
| 2b | Concurrencia real con conexiones independientes | **BLOCKED** | El equipo local no tiene `docker`, `podman`, `psql`, `pg_ctl` ni `initdb` instalados; `PGlite` es WASM monoconexión y está prohibido escribir en Supabase producción. |
| 3 | Auditoría y corrección de paginación de movimientos | **PASS** | Defecto comprobado en `v4.3.0` (`lt('created_at')` omitía filas con `created_at` idéntico de lotes). Corregido en `v4.3.1` con cursor compuesto `(created_at DESC, id DESC)` + test `useMovimientos.pagination.test.ts` (2/2 PASS). |
| 4a | Prueba continua de estabilidad de 30 min (shell producción) | **PASS** | `30m10s` en `https://afmstockcarnevale.netlify.app` (`v4.3.1`): Heap `2.61 → 1.90 MB` (`-0.71 MB`), `0` requests post-carga, `0 KB` post-carga, `0` requests Firebase, `0` errores (`D:\stockafm-backups\v43-stability-30m.json`). |
| 4b | Estabilidad 30 min con sesión autenticada y Realtime vivo | **NOT TESTED** | La corrida automatizada se ejecutó sin credenciales guardadas (`wsOpened: 0`). Canales únicos (`afm-productos-rt`, `afm-conteos-rt`) y limpieza en `unmount` verificados por auditoría de código. |
| 5 | Actualización real de PWA instalada (`v31 → v33`) | **PASS** | Verificado en Chromium contra servidor local: `cachesBefore: ["afmstock-shell-v31"]` → `cachesAfter: ["afmstock-shell-v33"]`, `0` errores. |
| 6 | Coincidencia GitHub `main` vs Netlify efectivo | **PASS** | GitHub `origin/main` = `d8d53b7d6bb9e787677b775cc0ef013135baf521` === Netlify `published_deploy.commit_ref` (deploy `6b20aea23905187bd140b22e`, `state: ready`, `/sw.js` = `afmstock-shell-v33`). |
| 7 | Consumo actual Supabase Plan Free (USD 0) | **PASS** | `supabase inspect db`: `14 MB / 500 MB` (`2.8%`), `Index Hit Rate: 1.00`, `Table Hit Rate: 1.00`. |
| 8 | TypeScript, Vitest, Build, `npm audit`, Playwright 8 res | **PASS** | `tsc --noEmit` (0), Vitest `25/25` (`95/95`), `vite build` OK, `npm audit --omit=dev` (0 vulns), Playwright `320`–`1920` px (`0` overflow, `0` errores). |
| 9 | Impresora térmica física Xprinter 58/80 mm | **NOT TESTED** | Requiere hardware físico en Ferretería Carnevale (guía en `HARDWARE_CHECKLIST.md`). |
| 10 | Escaneo QR con cámara física de celular en depósito | **NOT TESTED** | Requiere dispositivo físico en Ferretería Carnevale (guía en `HARDWARE_CHECKLIST.md`). |

## 2. Reconciliación Exacta de Pruebas Vitest (`96 → 93 → 95`)

Comparativa exacta `git diff 97582dc..6fe93ff -- "*.test.*"`:
- **Eliminadas (`-9` tests heredados de Firebase):**
  - `src/utils/firestoreErrors.test.ts` (`-2`): detección de cuota Firebase Spark `resource-exhausted`/429 y fallo `unavailable` de Firestore (archivo eliminado al quitar Firebase).
  - `src/services/productsService.test.ts` (`-7`): 5 pruebas de `adjustProductStock` contra mocks de `firebase/firestore` (`runTransaction`) y 2 pruebas de mapeo de campos legacy de documentos Firestore (`sku`/`codigo_barra`, `NaN`). Todas las invariantes reales de stock (negativos, inexistentes, ajustes, no-op) están cubiertas contra PostgreSQL real en `scripts/test-supabase-rpcs-pglite.mjs`.
- **Agregadas en `v4.3.0` (`+6` tests Supabase Native):**
  - `src/services/productsService.test.ts` (`+3`): `rpc_execute_stock_movement`, `rpc_confirm_multi_direct_income`, propagación de error `42501`.
  - `src/components/movements/MultiDirectIncomeModal.test.tsx` (`+2`): flujo multi-producto atómico + preservación de `operationId` ante fallo de red.
  - `src/services/supabase/client.test.ts` (`+1`): exposición segura de `isSupabaseConfigured`.
- **Total `v4.3.0`:** `96 - 9 + 6 = 93` pruebas (24 archivos).
- **Agregadas en `v4.3.1` (`+2` tests):** `src/hooks/useMovimientos.pagination.test.ts` (paginación keyset con fechas idénticas e inserciones concurrentes durante navegación) → **Total actual `v4.3.1`: 95 pruebas (25 archivos), 100% PASS**.

## 3. Consumo Actual Supabase Plan Free (`darxbcmazzshfyiyhnvb`)
Medido por `supabase inspect db db-stats` y `supabase inspect db table-stats` (solo lectura):
- **Tamaño total BD:** `14 MB` de `500 MB` (`2.8%` utilizado).
- **Tablas + Índices:** `1,120 kB` tablas + `976 kB` índices (`Index Hit Rate = 1.00`, `Table Hit Rate = 1.00`).
- **Filas estimadas:** `movimientos: 1347` (1000 kB), `historial_ediciones: 1073` (504 kB), `productos: 551` (448 kB), `cajas: 3` (80 kB), `retiros: 2` (64 kB), `ingresos_directos: 0` (40 kB), `archivo_historico_cuarentena: 13` (32 kB), `deposito_config: 1`, `contadores: 1`.
