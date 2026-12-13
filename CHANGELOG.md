# Changelog — AFM STOCK (Ferretería Carnevale)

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
