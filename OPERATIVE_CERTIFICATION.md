# AFM STOCK v4.3.0 — Certificación Operativa y Matriz de Pruebas (`OPERATIVE_CERTIFICATION.md`)

**Criterio de veracidad:** Toda verificación no ejecutada en hardware físico o en ventana extendida se clasifica explícitamente como `NOT TESTED` (nunca se declara `PASS` sin evidencia real).

## 1. Matriz de Certificación

| Categoría / Verificación | Estado | Evidencia Real |
| :--- | :---: | :--- |
| TypeScript (`npm run typecheck`) | **PASS** | 0 errores (`tsc --noEmit`) |
| Suite unitaria e integración (`vitest`) | **PASS** | 24/24 archivos, 93/93 tests aprobados (`--minWorkers=1 --maxWorkers=2`) |
| Build de producción (`npm run build`) | **PASS** | 1763 módulos, 0 chunks Firebase, `-39.9%` JS inicial |
| PGlite — 21 RPCs + ACL + Trigger + Multi-Income | **PASS** | `npm run test:pglite` (1/5/20/50 ítems, rollback mid-batch, idempotencia, conflicto, auth, reversión individual) |
| Simulación jornada laboral (3 empleados, ≥100 ops) | **PASS** | `scripts/simulate-workday-pglite.mjs`: **135 operaciones** (216 movimientos) en `484.3 ms`, 100% stock exacto |
| Auditoría de dependencias (`npm audit --omit=dev`) | **PASS** | 0 vulnerabilidades (`info:0, low:0, moderate:0, high:0, critical:0`) |
| Migración SQL aplicada a Supabase | **PASS** | `20261215000000_multi_direct_income_rpc.sql` (`Local == Remote` en 15/15 migraciones) |
| Respaldo pre-migración con hashes SHA-256 | **PASS** | `D:\stockafm-backups\supabase-afm-stock-2026-12-15T02-11-02-296Z` |
| Playwright 8 resoluciones (`320` a `1920`) | **PASS** | Capturas en `D:\stockafm-backups\v43-screenshots\`, 0 overflow horizontal, 0 requests Firebase |
| Producción solo lectura post-deploy | **PASS** | Verificado tras push a `main` y despliegue efectivo en Netlify |
| Estabilidad continua de 30 minutos reloj en vivo | **NOT TESTED** | No ejecutado por ventana de tiempo de sesión; mitigado con verificación de canales únicos y simulación de 135 ops |
| Impresora térmica física Xprinter 58mm/80mm | **NOT TESTED** | Requiere hardware físico en local (ver `HARDWARE_CHECKLIST.md`) |
| Escaneo QR con cámara física de celular en depósito | **NOT TESTED** | Requiere dispositivo físico en local (ver `HARDWARE_CHECKLIST.md`) |

## 2. Detalle de la Simulación de Jornada Laboral (`scripts/simulate-workday-pglite.mjs`)
- **Entorno:** PostgreSQL WASM (PGlite) aislado con las 15 migraciones exactas de producción. Cero escrituras en producción.
- **Total de operaciones:** **135** (`25` altas de productos, `15` ingresos directos múltiples, `15` reintentos idempotentes, `15` preparaciones de cajas, `24` recepciones parciales/completas, `3` cancelaciones de caja, `15` retiros múltiples, `15` movimientos individuales, `8` reversiones).
- **Movimientos persistidos:** `216` filas inmutables.
- **Resultado de reconciliación:** 25/25 productos coincidieron exactamente con el stock teórico esperado, sin saldos negativos ni duplicaciones.
