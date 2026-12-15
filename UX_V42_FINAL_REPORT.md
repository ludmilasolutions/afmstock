# AFM STOCK v4.2.0 — Informe Final de Productividad, Usabilidad y Seguridad Operativa

## 1. Resumen ejecutivo

AFM STOCK **v4.2.0** conserva íntegra la identidad visual aprobada en la v4.1.0, el esquema transaccional de Supabase (plan Free, USD 0) y la cuenta única compartida, enfocándose en reducir pasos operativos, corregir fugas de consistencia visual/funcional detectadas en el relevamiento (`D:\stockafm-backups\UI-UX-REVIEW`) y prevenir errores humanos en el depósito de Ferretería Carnevale.

---

## 2. Mejoras implementadas y problemas solucionados (UX-01 a UX-12)

1. **UX-01 — Seguridad operativa:**
   - **Cancelación de cajas protegida:** [LogisticsView.tsx](src/pages/LogisticsView.tsx) reemplaza la cancelación directa en 1 clic por un modal explícito (*«¿Querés cancelar esta caja?»*) que muestra código, estado, cantidad de productos, unidades totales y consecuencia, con botones diferenciados **Volver** y **Cancelar caja** y bloqueo contra doble clic.
   - **Historial de cambios migrado a Supabase:** [historyService.ts](src/services/historyService.ts) y [ProductHistoryModal.tsx](src/components/products/ProductHistoryModal.tsx) consultan `public.historial_ediciones` y `public.movimientos` en Supabase cuando `DATA_BACKEND === 'supabase'`, diferenciando carga, error con botón *Reintentar* y ausencia real de registros.
   - **Refresco inmediato de movimientos:** [useMovimientos.ts](src/hooks/useMovimientos.ts) expone `refreshMovements()` invocado desde [App.tsx](src/App.tsx) y [PhysicalCountView.tsx](src/pages/PhysicalCountView.tsx) tras ingreso directo, recepción, retiro individual/múltiple, ajuste, corrección de conteo, alta de producto y unificación, sin polling ni canales duplicados.
2. **UX-02 — Preparación de cajas ultrarrápida:**
   - [LogisticsProductPicker.tsx](src/components/logistics/LogisticsProductPicker.tsx) muestra nombre, marca, código, ubicación y stock informativo, permite seleccionar con `Enter`, agregar con `Enter` devolviendo el foco al buscador, y sumar con botón rápido `+1`.
   - [BoxFormModal.tsx](src/components/logistics/BoxFormModal.tsx) adopta 2 columnas en escritorio (`lg:grid-cols-2`), resumen fijo inferior, marca siempre visible y edición inline (`−`/`+`/input) en cada artículo, aviso de cambios sin guardar y pantalla post-preparación con accesos directos a **Imprimir etiqueta**, **Ver caja**, **Preparar otra caja** y **Finalizar**.
3. **UX-03 — Inventario móvil priorizando productos:**
   - [ProductsView.tsx](src/pages/ProductsView.tsx) organiza buscador compacto + filtros rápidos (`Todos`, `Sin stock`, `Stock bajo`) arriba, y agrupa `Marca`, `Sector`, `Categoría`, `Archivados` y `Ordenamiento` en un panel desplegable con contador de filtros activos y botón **Limpiar**.
4. **UX-04 — Recepción física optimizada:**
   - [BoxReceiveModal.tsx](src/components/logistics/BoxReceiveModal.tsx) diferencia visualmente `Esperado`, `Recibido antes`, `Pendiente` y `Recibir ahora`, mantiene `Seleccionar todos` y `Registrar diferencia`, agrega contadores de pendientes/diferencias y usa el botón descriptivo **`Confirmar ingreso de N unidades`**.
5. **UX-05 — Sumar stock ahora:**
   - [OperationsHomeView.tsx](src/pages/OperationsHomeView.tsx) actualiza el texto a *«Registrá mercadería que ya está físicamente en el depósito.»*; [App.tsx](src/App.tsx) evita superponer el tutorial sobre el modal y conserva la pantalla de fondo; [MovementFormModal.tsx](src/components/movements/MovementFormModal.tsx) muestra producto, marca, stock actual, cantidad y **stock resultante estimado** aclarando que el definitivo lo confirma el servidor.
   - *Nota técnica sobre ingreso múltiple:* el backend actual no dispone de una RPC atómica de ingreso directo múltiple (solo `rpc_execute_stock_movement` por artículo y `rpc_receive_box_items` para cajas); para preservar atomicidad no se simularon escrituras independientes y queda documentado como posible evolución futura.
6. **UX-06 — Retirar mercadería:**
   - [MultiWithdrawalModal.tsx](src/components/logistics/MultiWithdrawalModal.tsx) reutiliza el carrito rápido de 2 columnas con `LogisticsProductPicker` en modo retiro, mostrando marca, código, disponible, cantidad editable (`−`/`+`), stock resultante estimado y advertencia antes de descartar cambios.
7. **UX-07 — Movimientos y reversiones:**
   - [movementVisuals.ts](src/utils/movementVisuals.ts), [MovementTable.tsx](src/components/movements/MovementTable.tsx) y [MovementCard.tsx](src/components/movements/MovementCard.tsx) diferencian visualmente `Recepción de caja`, `Ingreso directo`, `Retiro`, `Conteo físico`, `Ajuste`, `Reversión` y `Alta inicial`, mostrando `stockAnterior → stockPosterior` y estado `Revertido`.
8. **UX-08 a UX-12 — Modales, tutoriales, lenguaje, toasts y accesibilidad:**
   - Eliminados los títulos `H1` duplicados entre `Header` y `.afm-module-head` (`MoreMenuView`, `SectorsView`, `PhysicalCountView`, `QualityCenterView`, `StatisticsView`, `DuplicatesView`).
   - [tutorialsData.ts](src/data/tutorialsData.ts) persiste el progreso de guías por dispositivo (`localStorage`) para evitar reapariciones forzadas en cada recarga, manteniendo reinicio sencillo desde Ayuda.
   - Lenguaje operativo consistente en español argentino (`Código de producto`, `Historial de cambios`, `Contar sin ver el stock registrado`, `Corregir diferencia`, `Revisar problemas del inventario`, `Unir productos duplicados`).
   - [ToastContext.tsx](src/context/ToastContext.tsx) reubicado abajo a la derecha (`bottom-20 md:bottom-5 right-0`) sin tapar controles superiores, con duraciones diferenciadas (`success` 3.5 s, `info` 4.5 s, `warning` 6.5 s y `error` persistente con `role="alert"`).

---

## 3. Comparativa real de productividad (datos ficticios en entorno aislado)

| Recorrido medido | Referencia v4.1.0 | Medición real v4.2.0 (`verify_v42.mjs`) | Mejora observada |
|---|---|---|---|
| Consultar un producto | 2 clics + texto | **2 clics** (`224 ms`) | Mantiene inmediatez con marca y stock en Inicio |
| Preparar caja de 5 productos | 16–19 interacciones | **7 clics** (`1730 ms`) con `+1` / Enter | **~60% menos interacciones** + etiqueta directa al confirmar |
| Preparar caja de 20 productos | No medido (~60+ interacciones) | **22 clics** (`2235 ms`) | Carga continua sin perder foco del buscador |
| Recibir caja completa | 4 clics | **4 clics** (`668 ms`) | Botón descriptivo `Confirmar ingreso de N unidades` |
| Registrar recepción parcial | 5 clics | **4 clics** (`266 ms`) | Diferencia clara entre recibido antes, pendiente y ahora |
| Sumar stock ahora | 4 clics (+ tutorial superpuesto 1.ª vez) | **4 clics** (`485 ms`) | Sin cambio de fondo ni superposición; stock estimado visible |
| Retirar varios productos | 6+ clics | **4 clics** (`483 ms`) | Carrito 2 columnas con `+1` y stock resultante estimado |
| Cancelar una caja | 1 clic sin confirmación (riesgo) | **2 clics** (`364 ms`) | Agrega control de seguridad explícito anti-error |
| Revertir una recepción | 2 clics | **2 clics** (`2032 ms`) | Conserva opciones `Dejar pendiente` / `Cancelar caja` |

---

## 4. Evidencia visual (Antes vs. Después)

- **Capturas «Antes» (v4.1.0):** `D:\stockafm-backups\UI-UX-REVIEW\` (`escritorio/`, `mobile/`, `modales/`, `flujos/`, `estados/`).
- **Capturas «Después» (v4.2.0):** `D:\stockafm-backups\v42-after-screenshots\`:
  - `after_01_preparar_caja_2col_desktop.png` — Carrito 2 columnas con marca, `−`/`+` y toast abajo sin tapar controles.
  - `after_02_post_preparar_caja.png` — Pantalla post-preparación con `Imprimir etiqueta`, `Ver caja`, `Preparar otra caja`, `Finalizar`.
  - `after_03_recepcion_descriptiva.png` — Checklist con botón `Confirmar ingreso de 16 unidades`.
  - `after_04_modal_cancelar_caja.png` — Modal de confirmación de cancelación de caja.
  - `after_05_sumar_stock_estimado.png` — Ingreso directo con stock actual y resultante estimado sobre `Inicio`.
  - `after_06_retiro_multiple_2col.png` — Retiro múltiple 2 columnas con estimado.
  - `after_07_movimientos_diferenciados.png` — Movimientos con badges diferenciados y columna `Stock anterior → posterior`.
  - `after_08_historial_cambios_supabase.png` — Historial de cambios leyendo `public.historial_ediciones` desde Supabase.
  - `after_09_inventario_movil_390.png` — Inventario móvil (`390×844`) sin overflow.

---

## 5. Resultados de pruebas y seguridad

- **TypeScript (`npm run typecheck`):** `0` errores.
- **Vitest (`24` archivos):** `96/96` pruebas aprobadas (incluidas `src/components/logistics/uxV42.test.tsx`, `src/App.quickActions.test.tsx` y `src/data/tutorialsData.test.ts`).
- **PostgreSQL aislado PGlite (`npm run test:pglite`):** PASS en las 20 RPCs, ACLs, idempotencia, reversión inteligente, 50 ítems y reparación sintética `C-000001`.
- **Playwright multi-resolución (`320, 360, 390, 412, 768, 1024, 1366, 1920` px):** `0` desbordamientos horizontales y `0` errores de página.
- **Cambios de backend:** no se requirió modificar ninguna migración SQL ni política RLS en Supabase.
- **Respaldo previo a publicación:** `D:\stockafm-backups\supabase-afm-stock-2026-12-15T01-12-52-650Z` (SHA-256 verificado).

---

## 6. Limitaciones pendientes y recomendaciones posteriores

1. **Ingreso directo múltiple atómico:** si se desea registrar ingresos directos de varios productos en una sola transacción, requerirá diseñar una RPC dedicada en Supabase (no se implementaron escrituras separadas no atómicas).
2. **Eliminación definitiva de dependencias heredadas de Firebase y `DashboardView.tsx`:** reservada para una misión separada de limpieza de bundle (`firebase` chunk actual ~530 kB) tras confirmar que no se necesita fallback de solo lectura.
3. **Impresión térmica física Xprinter y cámara real móvil:** validadas en emulación Chromium; conviene comprobar una impresión real en mostrador tras actualizar la PWA a `afmstock-shell-v31`.
