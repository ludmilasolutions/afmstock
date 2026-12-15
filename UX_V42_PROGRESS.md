# AFM STOCK v4.2.0 — Registro de Progreso (UX, Productividad y Seguridad Operativa)

- **Inicio / Cierre:** 2026-12-14
- **Rama de trabajo:** `feature/ux-productivity-v42` (integrada en `main` y etiquetada `v4.2.0`)
- **Punto de recuperación:** `checkpoint/pre-v42-20261214` (commit `735d364838c54a4cf4159df292f27fb4765b6f65`)
- **Respaldo Supabase previo verificado:** `D:\stockafm-backups\supabase-afm-stock-2026-12-15T01-12-52-650Z` (551 productos, 1347 movimientos, 1073 historial_ediciones, 3 cajas, 2 retiros, 13 cuarentena, `manifest.json` con SHA-256).

## Estado de etapas

- [x] **Preparación y protección:** checkpoint creado, rama `feature/ux-productivity-v42`, respaldo Supabase verificado.
- [x] **UX-01 — Seguridad operativa:** modal de confirmación de cancelación de caja (`LogisticsView.tsx`), lectura Supabase de `historial_ediciones` (`historyService.ts` + `ProductHistoryModal.tsx`) con estados de carga/error/vacío, y actualización inmediata de `MovementsView` tras cada mutación (`useMovimientos.ts` + `App.tsx`).
- [x] **UX-02 — Preparación de cajas ultrarrápida:** buscador enriquecido con nombre, marca, código, ubicación, stock informativo, agregado rápido por `Enter` y botón `+1` con foco automático (`LogisticsProductPicker.tsx`), carrito 2 columnas en escritorio y resumen fijo en móvil con marca y edición inline, advertencia de cambios sin guardar y vista post-preparación con `Imprimir etiqueta`, `Ver caja`, `Preparar otra caja` y `Finalizar` (`BoxFormModal.tsx`).
- [x] **UX-03 — Inventario móvil:** barra compacta con buscador y filtros rápidos (`Todos`, `Sin stock`, `Stock bajo`), panel desplegable de filtros avanzados (`Marca`, `Sector`, `Categoría`, `Archivados`, `Ordenamiento`) con contador activo y botón `Limpiar` (`ProductsView.tsx`).
- [x] **UX-04 — Recepción física optimizada:** checklist diferenciando `Esperado`, `Recibido antes`, `Pendiente` y `Recibir ahora`, diferencias parciales, resumen fijo y botón descriptivo `Confirmar ingreso de N unidades` (`BoxReceiveModal.tsx`).
- [x] **UX-05 — Sumar stock ahora:** texto principal actualizado en `OperationsHomeView.tsx`, sin cambio de pantalla de fondo ni superposición de tutorial sobre el modal, mostrando stock actual y stock resultante estimado con aviso de confirmación definitiva del servidor (`MovementFormModal.tsx`).
- [x] **UX-06 — Retirar mercadería:** patrón rápido 2 columnas con `LogisticsProductPicker` en modo retiro, marca, código, disponible, resultante estimado, advertencia de cambios sin guardar y botón `Confirmar Retiro (−N u.)` (`MultiWithdrawalModal.tsx`).
- [x] **UX-07 — Movimientos y reversiones:** clasificación visual diferenciada (`Recepción de caja`, `Ingreso directo`, `Retiro`, `Conteo físico`, `Ajuste`, `Reversión`, `Alta inicial`) y columna/dato `Stock anterior → posterior` (`movementVisuals.ts`, `MovementTable.tsx`, `MovementCard.tsx`).
- [x] **UX-08 — Modales y navegación:** operaciones rápidas sin cambio de fondo, advertencia antes de descartar cambios sin guardar, eliminación de títulos H1 redundantes entre `Header` y `.afm-module-head`.
- [x] **UX-09 — Tutoriales inteligentes:** persistencia por dispositivo en `localStorage` para no reaparecer en cada recarga a usuarios que ya los completaron, reinicio bajo demanda en Ayuda y cero bloqueo sobre confirmaciones críticas (`tutorialsData.ts`).
- [x] **UX-10 — Lenguaje operativo:** español argentino claro (`Código de producto`, `Historial de cambios`, `Contar sin ver el stock registrado`, `Corregir diferencia`, `Revisar problemas del inventario`, `Unir productos duplicados`).
- [x] **UX-11 — Notificaciones y errores:** toasts movidos a `bottom-20 md:bottom-5 right-0` (sin tapar botones superiores ni `MobileNav`), cierre diferenciado (`success` 3.5s, `info` 4.5s, `warning` 6.5s, `error` persistente con `role="alert"`).
- [x] **UX-12 — Accesibilidad y consistencia (WCAG 2.2 AA):** `role="alert"` / `role="status"`, foco en buscador/modales, targets `min-h-10`/`min-h-11`, contraste y teclado (`Enter`, `Escape`).
- [x] **Medición de productividad y pruebas:** 24/24 archivos Vitest (96/96 tests), `tsc --noEmit`, `test:pglite` PASS, `vite build`, Playwright 8 resoluciones (`320`–`1920` px) con `0` overflows y `0` `pageErrors`.
- [x] **Publicación v4.2.0 y reporte final:** `package.json` `4.2.0`, `sw.js` `afmstock-shell-v31`, `UX_V42_FINAL_REPORT.md`, integración en `main`, tag `v4.2.0` y verificación en Netlify.
