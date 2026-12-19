# Changelog — AFM STOCK (Ferretería Carnevale)

## [4.3.2] — 2026-12-19

### Optimización de Experiencia Operativa (sin rediseño general)
- **Buscador compartido (`LogisticsProductPicker`):** atajos inline `+1`, `+5` y `+10` por resultado, indicador `En lista: N` para productos ya cargados, eliminación del bloque fijo de cantidad cuando no hay producto seleccionado, y ocultamiento del badge de stock distractor durante `Preparar caja`.
- **Carritos y edición de cantidades (`BoxFormModal`, `MultiWithdrawalModal`, `MultiDirectIncomeModal`):**
  - Altura útil del carrito de escritorio ampliada de `323 px` (`3,7` filas) a `445 px` (`6,2` filas visibles simultáneamente).
  - Edición libre del campo numérico del carrito (permite borrar completamente el valor para escribir otro número) con validación inline clara.
  - En `Retirar mercadería`: error inline inmediato si se supera el stock disponible (también ante cambios concurrentes en vivo), sin ignorar silenciosamente el valor ingresado, y **nueva pantalla post-confirmación** con código de retiro, detalle de stock y accesos `Registrar otro retiro`, `Ver movimientos` y `Finalizar`.
  - Observaciones colapsables (`+ Agregar observación`) para no interrumpir el recorrido principal.
- **Experiencia móvil (`320`–`412 px`):** pie fijo reducido de `187 px` a `55–61 px` (`-67%` a `-71%`), aumentando el espacio útil con teclado abierto en `+35%` a `+61%`, y conmutador compacto `Buscar productos | En lista` dentro del modal.
- **Notificaciones (`ToastContext`):** deduplicación de toasts idénticos, límite máximo de 2 simultáneos y eliminación de notificaciones redundantes al sumar unidades cotidianas.
- **PWA:** Service Worker actualizado a `afmstock-shell-v35`. Sin cambios de backend ni migraciones SQL.

## [4.0.0] — En preparación (`feature/supabase-migration-v4`)

### Arquitectura Supabase (PostgreSQL + Auth + RLS + RPCs ACID + Realtime + Storage)
- Proyecto `afm-stock` (`darxbcmazzshfyiyhnvb`) provisionado en São Paulo (`sa-east-1`, Plan Free, **$0**).
- 11 tablas relacionales con restricciones `CHECK (cantidad >= 0)` e índices de búsqueda, incluyendo `archivo_historico_cuarentena` para preservación 100% sin pérdida de registros históricos incompatibles.
- 8 funciones RPC ACID (`SECURITY DEFINER`, `SET search_path = ''`, `SELECT ... FOR UPDATE`, idempotencia por `operation_id`, `REVOKE ALL FROM PUBLIC`, `GRANT EXECUTE TO authenticated`) que eliminan el límite de 5 ítems por bloque de Firestore (hasta 50 ítems en 1 sola transacción SQL).
- RLS Zero Trust verificado en vivo contra PostgreSQL para la cuenta compartida `ferreteriacarnevale@gmail.com`.
- Bucket privado `product-photos` con políticas RLS en Storage (1 GB gratuito).
- Migración preliminar verificada con matriz de conciliación 0 pérdida: 551 productos, 1.338 movimientos válidos, 13 movimientos históricos en cuarentena y 1.058 registros de historial de ediciones.

## [3.0.0] — 2026-12-13

### Agregado
- **Centro de Operaciones (Inicio):** Pantalla principal orientada a tareas diarias del depósito con indicador Online/Offline, acciones rápidas móviles y panel prioritario de pendientes.
- **Organización de los 3 Sectores (`configuracion/deposito`):** Nombres configurables (`Sector 1`, `Sector 2`, `Sector 3`), filtro por sector/sin ubicación y asignación individual o masiva sin alterar stock.
- **Centro de Alertas Operativas:** Detección automática de cajas pendientes/en traslado, recepciones parciales, comprobantes desactualizados, conteos sin conciliar, sin stock, stock bajo, sin ubicación, posibles duplicados y borradores antiguos, con opción de posponer 24h o descartar.
- **Conteo Físico y Conciliación (`conteos`):** Sesiones por sector, categoría o general, modo conteo ciego, guardado de avances sin tocar stock, detección de movimientos concurrentes y conciliación atómica e idempotente.
- **Centro de Calidad del Inventario:** Diagnóstico que distingue errores reales (duplicados, códigos repetidos) de campos opcionales y registros históricos preservados.
- **Estadísticas y Reportes:** Métricas operativas por período (7d/30d/90d/todo), distribución por sectores, top de movimiento, diferencias en conteos y exportación CSV.
- **Navegación Simplificada y Code Splitting:** Menú agrupado en 4 bloques en escritorio y 5 accesos en móvil; carga diferida (`React.lazy`) que redujo el bundle principal en un **40.4%** (208.55 kB → 124.29 kB).
- **Guía de Uso Definitiva (Offline):** Incorporada la sección «Guía rápida para empezar» con la regla fundamental de recepción física y recorridos prácticos en español argentino.

### Seguridad e Infraestructura
- Reglas de Firestore (`firestore.rules`) endurecidas con validación atómica `getAfter()`/`existsAfter()`, inmutabilidad de recepciones y conteos conciliados, y denegación por defecto (Zero Trust) para cuenta única compartida (`ferreteriacarnevale@gmail.com`).
- PWA Service Worker actualizado a `afmstock-shell-v8`.
- Costos adicionales: **$0** (Firebase Plan Spark gratuito; fotografías desactivadas).
