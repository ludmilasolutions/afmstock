# AFM STOCK v4.3.0 — Arquitectura Supabase Native (`SUPABASE_NATIVE_ARCHITECTURE.md`)

## 1. Resumen Arquitectónico

A partir de **v4.3.0**, AFM STOCK opera de forma **100% nativa sobre Supabase** (PostgreSQL + Auth + Realtime + RLS + RPCs `SECURITY DEFINER`), sin ninguna dependencia de Firebase ni Firestore en el frontend (`0` imports, `0` paquetes `firebase` en `package.json`, `0` solicitudes a dominios Firebase).

```
[PWA React 18 + Vite 5 + TS]  (Netlify · afmstockcarnevale.netlify.app · SW v32)
       │
       ├── Supabase Auth (cuenta única compartida: ferreteriacarnevale@gmail.com)
       ├── Supabase Realtime (canal incremental afm-productos-rt + afm-conteos-rt)
       └── PostgreSQL 15+ (darxbcmazzshfyiyhnvb · São Paulo · Plan Free $0)
             ├── RLS Zero-Trust (public.is_authorized_afm_user())
             ├── Trigger protector de stock (bloquea UPDATE directo a productos.cantidad)
             └── 21 RPCs SECURITY DEFINER (set search_path = '', advisory locks, idempotencia)
```

## 2. Eliminación de Deuda Técnica Firebase (Etapa 02)
- Removido el paquete `firebase` (`-74` dependencias transitivas) y el chunk `manualChunks.firebase`.
- Eliminados los módulos heredados del frontend: `src/services/firebase/`, `authService.ts`, `productsService.ts`, `movementsService.ts`, `draftsService.ts`, `logisticsService.ts`, `inventoryTransactionService.ts`, `firestoreErrors.ts` y `DashboardView.tsx`.
- Extraído helper puro `src/services/operationId.ts` (`generateOperationId`) sin acoplamiento a ningún SDK.
- El proyecto remoto de Firebase (`ferreteria-sistema`) **no fue eliminado** y permanece en modo histórico de solo lectura junto con sus respaldos locales fuera de Git.

## 3. Catálogo de RPCs Transaccionales (21 funciones verificadas)
Todas las funciones tienen `SECURITY DEFINER`, `SET search_path = ''`, verificación `public.is_authorized_afm_user()`, `REVOKE ALL FROM PUBLIC, anon` y `GRANT EXECUTE TO authenticated`:

1. `rpc_create_product_with_stock`
2. `rpc_update_product_metadata`
3. `rpc_set_product_archived`
4. `rpc_execute_stock_movement`
5. `rpc_confirm_multi_direct_income` (**Nueva en v4.3.0** — ingreso directo múltiple atómico de 1 a 50 productos)
6. `rpc_confirm_multi_withdrawal`
7. `rpc_revert_movement`
8. `rpc_receipt_context`
9. `rpc_revert_box_receipt`
10. `rpc_merge_products`
11. `rpc_create_box`
12. `rpc_update_box`
13. `rpc_transition_box`
14. `rpc_cancel_box`
15. `rpc_record_box_print`
16. `rpc_receive_box_items`
17. `rpc_create_transfer`
18. `rpc_create_count_session`
19. `rpc_save_count_progress`
20. `rpc_reconcile_count_item`
21. `rpc_process_draft_to_stock`

## 4. Modelo de Ingreso Directo Múltiple (`20261215000000_multi_direct_income_rpc.sql`)
- **Tabla:** `public.ingresos_directos` (RLS `SELECT` exclusivo para cuenta autorizada; escrituras únicamente vía RPC).
- **Contador:** `public.contadores.ingreso_seq` → códigos correlativos `I-000001`.
- **Garantías:**
  - Bloqueo determinístico por `ORDER BY id FOR UPDATE` (sin deadlocks).
  - Advisory lock por `operation_id` + comparación canónica de `operation_request` (reintentos idénticos devuelven el resultado original; payloads distintos rechazan con `23505`).
  - Límite de 1 a 50 productos, cantidades enteras positivas, sin duplicados, sin productos archivados ni unificados.
  - Inserta 1 movimiento individual (`tipo = 'entrada'`) por producto referenciando el lote `I-XXXXXX`, permitiendo reversión individual posterior sin romper trazabilidad.

## 5. PWA y Caché (`public/sw.js` — `afmstock-shell-v32`)
- Network-First para documentos HTML (asegura despliegue inmediato).
- Stale-While-Revalidate para assets estáticos del propio origen.
- Exclusión estricta de `supabase.co`, `supabase.in`, `/rest/v1`, `/auth/v1`, `/realtime/v1` y todo origen externo.
