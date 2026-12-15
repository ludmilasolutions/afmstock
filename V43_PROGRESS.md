# AFM STOCK v4.3.0 — Bitácora de Progreso (`V43_PROGRESS.md`)

- **Rama de trabajo:** `feature/supabase-native-v43`
- **Punto de recuperación Git:** `checkpoint/pre-v43-20261214` (`97582dc106a0e2d4c30ac9b64a843b1a369c31cc`)
- **Versión objetivo:** `v4.3.0` (`afmstock-shell-v32`)
- **Proyecto Supabase:** `darxbcmazzshfyiyhnvb` (`afm-stock`, São Paulo, Plan Free, USD 0)
- **Respaldo pre-migración verificado (SHA-256):** `D:\stockafm-backups\supabase-afm-stock-2026-12-15T02-11-02-296Z`
  - `deposito_config`: 1 | `contadores`: 1 | `productos`: 551 | `movimientos`: 1347 | `historial_ediciones`: 1073 | `cajas`: 3 | `retiros`: 2 | `archivo_historico_cuarentena`: 13

## Estado por etapa

- [x] **Fase 0 — Protección, checkpoint Git, respaldo Supabase y línea base**
  - Checkpoint `checkpoint/pre-v43-20261214` creado.
  - Respaldo completo con manifiesto SHA-256 fuera del repositorio.
  - Benchmark base del motor de búsqueda y tamaños de bundle v4.2.0 registrados.
- [x] **Etapa 01 — Ingreso directo múltiple atómico (SQL RPC + PGlite + UI)**
  - Migración `supabase/migrations/20261215000000_multi_direct_income_rpc.sql` (`ingresos_directos`, `contadores.ingreso_seq`, `rpc_confirm_multi_direct_income`).
  - Pruebas PGlite exhaustivas (1/5/20/50 ítems, idempotencia, conflicto de payload, validaciones, rollback atómico mid-batch, ACL `anon` denegado / `authenticated` autorizado, reversión individual posterior).
  - UI `MultiDirectIncomeModal` con `LogisticsProductPicker` (`mode="income"`), 2 columnas en escritorio, resumen sticky móvil, pantalla post-confirmación real del servidor y pruebas unitarias.
- [x] **Etapa 02 — Supabase Native (eliminación de Firebase en frontend)**
  - `firebase` eliminado de `package.json` y `package-lock.json` (`-74` paquetes npm).
  - `manualChunks.firebase` reemplazado por `supabase` en `vite.config.ts`.
  - Eliminados servicios heredados de Firebase en `src/` y `DashboardView.tsx`.
  - 0 imports de `firebase` o `firestore` en el código fuente del frontend; `useMovimientos` paginado nativamente sobre Supabase.
- [x] **Etapa 03 — Rendimiento extremo y optimización de buscador/chunks**
  - `SearchEngine` optimizado con caché `WeakMap<Producto, IndexedProduct>` y Levenshtein de 2 filas con corte temprano (`8.3×` a `12.9×` más rápido entre 551 y 20.000 productos).
  - Lazy loading agregado a `ThermalReceiptModal` (`qrcode`), `PracticeSandboxModal` y `ProductHistoryModal`.
  - Reducción de ~40% raw / ~36.5% gzip en JS inicial (`firebase` de 561.57 kB eliminado por completo).
- [x] **Etapa 04 — PWA v32 y estabilidad**
  - `public/sw.js` actualizado a `afmstock-shell-v32`, excluyendo estrictamente APIs de Supabase.
  - `AuthContext` endurecido ante ausencia de configuración sin excepciones no capturadas.
- [x] **Etapa 05 — Certificación operativa y seguridad**
  - Simulación de jornada laboral de 3 empleados en PGlite (`scripts/simulate-workday-pglite.mjs`): **135 operaciones** (216 movimientos) en `484.3 ms`, 100% de reconciliación exacta.
  - `npm audit --omit=dev`: **0 vulnerabilidades**.
- [x] **Etapa 06 — QA integral**
  - `npm run typecheck`: PASS.
  - `npx vitest run --minWorkers=1 --maxWorkers=2`: **24/24 archivos, 93/93 tests PASS**.
  - `npm run test:pglite`: **21/21 RPC ACLs y todas las pruebas de invariantes PASS**.
  - `npm run build`: PASS (`1763` módulos, `9.56 s`).
  - Playwright 8 resoluciones (`320` a `1920`) verificado con capturas en `D:\stockafm-backups\v43-screenshots\`.
- [x] **Etapa 07 — Migración SQL y publicación `v4.3.0`**
  - `supabase db push` aplicado a `darxbcmazzshfyiyhnvb` (`Local == Remote` en las 15 migraciones).
  - Integración en `main`, tag `v4.3.0`, push y verificación efectiva en Netlify en progreso de cierre.
- [x] **Etapa 08 — Documentación final**
  - `V43_FINAL_REPORT.md`, `V43_PROGRESS.md`, `PERFORMANCE_BEFORE_AFTER.md`, `SUPABASE_NATIVE_ARCHITECTURE.md`, `OPERATIVE_CERTIFICATION.md`, `HARDWARE_CHECKLIST.md` y `QA_PROGRESS.md`.
