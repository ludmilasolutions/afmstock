# AFM STOCK 4.0 - QA Progress

Updated: 2026-12-13 (America/Buenos_Aires)
Branch: main at f98f3af

## Stage 1 - Production and Supabase connectivity
- PASS (repository state): main and origin/main were confirmed synchronized at f98f3af before this continuation. Not repeated.
- PENDING: HTTP production status and Supabase project connectivity.
- Credentials are not recorded here.

## Stage 2 - QA script safety review
- PASS: inspected scripts/qa-playwright-prod.mjs. Navigates production login page, checks layout/errors/Firebase requests, writes screenshots outside Git. No login and no application writes.
- BLOCKED pending explicit isolation: scripts/test-supabase-v4-live.mjs issues anonymous write/RPC attempts. Do not run against production without confirming no mutation risk.
- BLOCKED: scripts/test-supabase-v4-acid.mjs inserts, updates, and deletes a test product in Supabase. This writes to production and is excluded by mission constraints.
- PASS (read-only): scripts/qa-e2e-postgres-all-rpcs.mjs performs selects/counts and Auth user listing. It reveals operational data, keep outputs redacted and outside Git.
- PASS (read-only): scripts/backup-supabase.mjs paginates table reads and writes JSON/hash files outside Git. Omits schema/functions/policies/storage/Auth restore material, so it is not a full restorable backup.

## Stage 3 - Local tests
- PENDING.

## Stage 4 onward
- PENDING.

## Stage 1 - Production and Supabase connectivity
- PASS: production URL returned HTTP 200 to HEAD.
- PASS: Supabase CLI lists project darxbcmazzshfyiyhnvb as ACTIVE_HEALTHY, linked, in organization qkkyepugqhawyznmbife, region sa-east-1.
- BLOCKED: no SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY environment variables in this execution session. No secret values were inspected or recorded.

## Stage 2 - QA scripts
- PASS: `node scripts/qa-playwright-prod.mjs` completed. Login landing screen displayed AFM STOCK, no public registration, 7 viewport checks passed, no console/page errors, no Firebase requests. Screenshots are outside Git at D:\stockafm-backups\qa-screenshots.
- DO NOT RUN against production: `test-supabase-v4-acid.mjs` inserts, updates and deletes a product. This conflicts with no production data changes during tests.
- NOT RUN: `test-supabase-v4-live.mjs`, because it attempts anonymous insert/RPC calls against production. Requires confirmed zero-write policies or isolated staging.

## Stage 3 - Local test suite
- PASS: `npm test -- --reporter=dot`: 18 files, 69 tests passed in 40.27s.

## Remaining
- Authenticated browser inspection, RPC and data contract audit against actual DB, C-000001 read-only relation inspection, isolated PostgreSQL test environment, functional/concurrency tests, fresh full backup and restoration verification, and any safe publication remain pending.
- No production data has been changed. No code correction or deployment made in this continuation.

## Continuation stage 4 - Local access and pending artifacts
- PASS: `supabase status` reports local Docker daemon unavailable. No Windows restart attempted.
- PASS: no local `.env` file is present; only `.env.example` exists. Environment variable presence was checked without reading secret contents. SUPABASE_URL / anon / service key are not set in this session.
- PASS: linked CLI project config targets darxbcmazzshfyiyhnvb. CLI session can list the authorized project, but remote SQL/API tools requiring database credentials are unavailable via current shell.
- PASS: inspected `scripts/qa-playwright-authenticated.mjs`. It uses visible Chromium, takes no credentials, clicks only module navigation, and captures/report telemetry. Its auth detector waits for text `AFM STOCK v4`, while public login displays `AFM STOCK 2.0`; thus it does not robustly establish authentication and needs manual sign-in plus observation before trusting its report. The required manual sign-in window is open and handed to the user.
- PASS: inspected `supabase/repairs/C-000001_repair_PROPOSED.sql`. It is outside migrations and ends in ROLLBACK, so it cannot persist changes as written. It locks the box and does not update stock or create movements. It recalculates quantities by product ID plus descriptive note text, but does not constrain to the named source/reversal IDs, verify exact linkage or expected current box state, and could include unrelated historical entries. Keep unapplied. Need revise into a strict guarded repair after remote read-only evidence; no repair applied.

## Continuation stage 5 - Static audit (analysis only, no live RPC execution)
- PASS: enumerated all migration-defined RPCs and relevant RLS/trigger clauses.
- Finding: RPCs generally check authorized email and stock updates use a transaction-local `afm.allow_stock_update` flag guarded by a BEFORE UPDATE trigger. Local execution is blocked because Docker is unavailable.
- Finding: several SECURITY DEFINER routines have `search_path = ''` with schema-qualified relations, which is safer. Earlier migration versions set `search_path = public`; later replacements need checking against final deployed definitions. Static source inspection cannot verify the deployed catalog.
- Finding: `rpc_execute_stock_movement` checks existing operation_id and returns it without validating request payload equality. Concurrent duplicate operation IDs rely on the unique constraint and may return a uniqueness error rather than prior result. Idempotency contract needs tests/hardening.
- Finding: `rpc_merge_products` locks primary then secondary in caller-provided order, which can deadlock for reversed concurrent pairs. It also has a retry edge where an existing operation_id skips movement insert but repeats merge effects. Needs isolated regression test and likely correction.
- Finding: product stock table policy permits authenticated UPDATE on all columns, with trigger protecting only quantity. RPC-only stock changes are enforced, but metadata remains directly writable as intended by UI/service model.
- Finding: `rpc_create_box` checks empty item array but needs explicit null/type/size/item validation review; no claim of complete RPC security proof yet.
- LIMITATION: these are static findings from migration text, not execution results against PostgreSQL.

## Still pending
- Authenticated read-only browser inspection after user signs in.
- Remote catalog/RPC/data checks and C-000001 relationship evidence. No secret values collected.
- More detailed review of every RPC and TypeScript/PostgreSQL contract.
- Isolated PostgreSQL tests without Docker and no Windows restart.
- Full schema/data backup and restoration test.

## Continuation stage 6 - Authenticated browser inspection (read-only)
- PASS: authenticated session confirmed in visible production browser as the configured shared account; no credentials copied or recorded.
- PASS: dashboard showed 183 products without stock.
- PASS: inventory screen loaded and showed 551 total products with brand/category filters and stock status; no spinner or visible NaN/undefined in inspected view. No product action buttons were activated.
- PASS: movement history loaded and displayed 250 recent movements. The first two shown for Lampara 07w calida correspond to the stated receipt +2 and reversal -2, with matching IDs embedded in descriptive notes. This visually corroborates the event pair, not box row relationships or current stock through SQL.
- PASS: navigation to `Más herramientas` rendered all module links. Movement history rendered without stuck loading.
- PENDING: deeper per-module inspection, 15-minute monitoring, remote read-only SQL evidence, isolated transactional tests, schema-complete backup/restore.
- Browser remains authenticated for continuation. No production mutations were performed.

## Continuation stage 7 - Further authenticated read-only navigation
- PASS: production `Sectores del Depósito` rendered. UI shows Sector 1 = 0, Sector 2 = 0, Sector 3 = 0, and all 551 products as "Sin ubicación". This is a material discrepancy requiring owner review; no sector assignments/config changes made.
- PASS: opened `Logística de Cajas y Retiros`; initial view remained at "Cargando módulo..." when checked. Marked as pending load/failure, not passed.
- PASS: authenticated `Historial de Movimientos` still showed the two C-000001 movements. No action button was clicked.
- PENDING: inspect logistics after stable render; other modules, practice sandbox audit, and 15-minute stability telemetry.
- No write actions used.

## Continuation stage 8 - Sector data lineage and logistics loading
- PASS (existing Supabase backup read-only): snapshot `supabase-afm-stock-2026-12-13T07-38-12-625Z` contains 551 product rows; 0 rows have a non-empty `sector`; 15 have a non-empty legacy `ubicacion`. `deposito_config.json` has all three expected IDs (`sector_1`, `sector_2`, `sector_3`) with default names. No inventory quantities were changed.
- PASS (static migration mapping): `scripts/migrate-firebase-to-supabase.mjs` explicitly preserves both `ubicacion` and `sector` as trimmed text fields; frontend `mapRowToProducto` maps both fields directly. Sector UI counts products only by `sector`, while legacy `ubicacion` is displayed separately. Therefore the current UI is consistent with the backed-up Supabase field values; it is not evidence that all 551 originally had sector IDs.
- BLOCKED: Firebase backup directories referenced locally did not expose readable collection files in this execution, so a product-by-product source comparison cannot yet establish whether sector IDs existed before migration. No arbitrary recovery performed.
- PASS (authenticated UI): logistics initially showed loading, then rendered on a later inspection. Counts were 0 pending, 0 in transfer, 0 partial receipts, 1 completed/cancelled. Withdrawals tab showed 0 records. This makes the earlier loading state transient, with no confirmed infinite spinner.
- PENDING: prepare/receive/withdraw detail modals, counts/reconciliation, duplicates, practice sandbox, 15-minute HTTP/Realtime monitor, full RPC/trigger/RLS audit, isolated DB tests, schema-complete backup/restore. No writes performed.

## Continuation stage 9 - Safe workflow screens
- PASS: opened the real `Preparar Nueva Caja` form from authenticated logistics. It states preparation does not alter stock. Confirm/Save controls were not activated; modal and tutorial were closed without submitting.
- PASS (limited): `Recibir mercadería` displayed the existing interactive guide. No receive/checklist operation was submitted. Detailed checklist screen remains pending because no real box was selected and no operation should be simulated in production.
- PENDING: capture timings/HTTP/Realtime for 15 minutes; inspect remaining read-only modules (count, stats, duplicates, quality, quick notes); static exhaustive SQL and practice isolation audit; isolated Postgres; new backup/restoration.
- Recent findings preserved: current live sector assignments all empty and local Supabase snapshot has sector count zero. Historical comparison remains pending, per owner decision.
- No production data writes; no files modified except QA_PROGRESS.md.

## Continuation stage 10 - Automated audit setup and local checks
- PASS: existing snapshot JSON files verified against manifest SHA-256 values (no mismatches).
- PASS: `npm run typecheck` and production build succeeded. Build reports existing bundle warning: `firebase` chunk 561.57 kB (gzip 132.73 kB). No code changed in this step.
- PASS: source-mode practice has unit coverage for no Firestore imports, isolated stock behavior, and fake IDs. Runtime network interception in authenticated production remains pending; no practice actions run in live account.
- PostgreSQL local check: no `psql`, `postgres`, `initdb`, `pg_ctl`, Podman, or Docker daemon detected in PATH/standard install. Supabase local start already fails because Docker is absent. Investigate WASM PostgreSQL package in external temp without changing repo dependencies.
- Repair C-000001 remains unmodified/unapplied. Existing SQL is guarded by ROLLBACK but uses note text to infer linkage and lacks strict row-count/current-state preconditions. Avoid applying.
- Authenticated UI review: preparation form opened, explicitly explains no stock change, then closed without submit. Receive action showed tutorial; no live receive executed.

## Continuation stage 11 - PostgreSQL isolated alternative
- PASS: investigated Windows native PostgreSQL executables and common paths; none installed. Docker daemon unavailable.
- PASS: installed `@electric-sql/pglite` into a task-specific directory under `%TEMP%`; no repository dependency or Windows service changes.
- PASS: executed all seven migration SQL files in isolated PGlite 0.3.x after removing only platform-managed extension creation and Supabase Realtime publication statements, and providing stub auth/storage schemas. All migration DDL/functions/triggers/policies compiled.
- Difference: PGlite is embedded WASM PostgreSQL, not full Supabase. The run did not verify Supabase Auth JWT behavior, Storage, Realtime publication, network RLS enforcement, or production's deployed catalog.
- Catalog finding: all eight expected RPCs are SECURITY DEFINER. Seven final functions have empty search_path. `rpc_create_box` final proconfig remains `search_path=public`, making its SECURITY DEFINER path less hardened. This is a concrete security hardening candidate, but do not publish until regression testing in isolated DB and review dependencies.
- PASS: manifest hashes of prior Supabase JSON backup validated. This proves file integrity only, not completeness or restorability.
- PENDING: run actual isolated RPC transaction/idempotency/concurrency tests, improve backup restoreability verification, authenticated module automation and 15-minute telemetry. Do not conflate migration compilation with RPC execution tests.

## Continuation stage 12 - Isolated RPC suite and hardening
- PASS: Added repeatable `npm run test:pglite` isolated runner and `@electric-sql/pglite` dev dependency. Harness runs all seven migrations plus the hardening migration, stubbing only Supabase-managed Auth/Storage and skipping Realtime publication.
- PASS: eight SECURITY DEFINER RPC ACLs checked in isolated catalog: anon cannot EXECUTE; authenticated can.
- PASS: RPC execution fixtures cover create product with initial stock; entry/exit; box preparation preserves stock; full receipt; 50-item receipt; multi-withdrawal; reconciliation; merge; reversal; negative and zero rejection; unauthorized identity rejection; idempotent movement retry; full rollback of a withdrawal whose later item fails; and 100 sequential (not concurrent) movements.
- PASS: exact synthetic C-000001 scenario (40 -> 42 -> 40) and proposed repair script replayed on fake rows. It reopens the box, keeps stock 40, preserves both movements, and second committed replay is idempotent. Production repair remains unapplied.
- PASS: new migration sets `rpc_create_box` SECURITY DEFINER search_path to empty. PGlite compile, proconfig check, runtime box create and receipt tests pass.
- LIMIT: no concurrent DB sessions, hosted Supabase RLS/HTTP, Auth, Storage, Realtime, or production catalog validated.
- Local dependencies changed to add PGlite only as dev dependency. npm install reported 18 existing dependency audit findings (9 moderate, 7 high, 2 critical); no broad audit fix run.
- MCP: `codex mcp add` configured project-specific `read_only=true` endpoint and `codex mcp login` succeeded. `codex mcp list` showed Supabase enabled with OAuth. No write-capable service credential was added.
- Browser 15-minute monitor remains blocked from automation because Chrome exposes no remote debugging port and the authenticated in-app session cannot be attached to Playwright from the local process. No new authentication state was saved. No monitoring result claimed.
- PASS: committed and pushed verified SQL hardening plus isolated test runner to `main` as `fabea2d` (`fix(security): harden box RPC search path`). This changes no frontend bundle and applies no remote SQL migration. Existing unrelated untracked QA/auth/repair files were preserved.
- PENDING: verify Netlify deploy after push. Since only SQL/docs/test tooling changed, production app bundle is expected unchanged, but no deployment status claim yet.

## Final stabilization continuation - 2026-12-13
- PASS: Supabase CLI access rechecked against linked project `darxbcmazzshfyiyhnvb`. `supabase migration list --linked` now shows all eight local migrations applied remotely, with no pending migration. Remote `pg_proc.proconfig` confirms `rpc_create_box(jsonb,text,boolean)` has `search_path=""`.
- PASS: fresh logical app-data backup completed immediately before repair at `D:\stockafm-backups\supabase-afm-stock-2026-12-13T08-04-27-444Z`; a post-repair updated backup is at `D:\stockafm-backups\supabase-afm-stock-2026-12-13T08-11-00-670Z`. The latter manifest SHA-256 hashes all verify. It includes 551 products, 1,340 movements, 1,058 edit-history rows, one box and 13 quarantined archive rows. Backup script does not include hosted auth/storage/platform configuration.
- PASS: production preconditions for C-000001 were freshly queried: stock 40; original receipt is `entrada` qty 2, marked reverted by `rev_1797145741398`; the reversal references the original and has qty 2; no subsequent movement exists for the product; both historical rows remain. The guarded transaction reopened only the box (`estado=preparada`, `cantidadRecibida=0`) and appended an event with the two movement IDs and timestamp. Post-query confirms stock remains 40, the two referenced movement IDs persist, product movement count remains four, and the box history contains one repair event. No stock or movement row was changed.
- LIMIT: SQL Editor execution did not provide an `auth.jwt()->>'email'` claim; therefore the new event's `usuario` is null. The event remains traceable by timestamp, event type, and exact movement references; the dashboard's authenticated SQL execution history is the actor-level audit trail. No further production write was made.
- PASS: restored all 11 app-data JSON tables into an isolated PGlite database with current migrations. Every table count and sorted primary-key set matches the source JSON; product stock sum `5298` and movement quantity sum `12294` match exactly; all movement-to-product references resolve; C-000001 restores as prepared. The executable is `scripts/test-pglite-restore.mjs`. This is a logical app-data restore only; hosted Auth, Storage, Realtime, roles/grants/secrets/extensions and platform settings require full Supabase/PostgreSQL services.
- PASS: compared pre- and post-repair backup manifests. Only `cajas.json` changed; `productos`, `movimientos`, and `historial_ediciones` SHA-256 values are identical.
- PASS: all existing unit tests completed: 18 files, 69/69 tests. `npm run typecheck`, `npm run build`, and `npm run test:pglite` passed. The build retains the known Firebase chunk warning at 561.57 kB; no Firebase dependency was removed.
- PASS: Netlify public site API reports published deploy `6b1e514649921ec50016ec51`, branch `main`, state `ready`, commit `fabea2dd810479c7aeaf7fa6082b033cfaf4ec7a`, created 2026-12-13 08:03 UTC. Production URL returns HTTP 200 and serves `/assets/index-BJd5GMv8.js`. The local build asset hash differs because the local build used a different Vite environment than Netlify; deployment identity is confirmed by Netlify's published-deploy metadata. No application/frontend source change was made in `fabea2d`.
- PASS (15-minute passive run, 08:15:49 UTC start): independent non-persistent Playwright Chromium authenticated and monitored for 15 minutes. Home, inventory and movements had no stuck spinner, NaN/undefined, or horizontal overflow. During the passive window: zero Supabase REST/RPC/Auth requests and zero product refetches; one WebSocket was observed from the page session; no console errors or page errors. No test or browser action changed production data.
- LIMIT: this first completed run's `firebaseRequestsTotal=1` came from the old broad substring classifier (`/firebase/i`), which can count the static SDK bundle path and does not prove a Firebase backend request. It did not record HTTP status codes or WebSocket closures. The script has since been corrected to classify Firebase hostnames and record HTTP status/failure and Realtime close/error counts, but those new fields are not part of this completed run.
- BLOCKED (follow-up UI check): the first run timed out selecting the receive and More navigation because accessible names include count badges. Those selectors are now widened; a read-only logistics route check for C-000001 is added to the script. The temporary Chromium context closed at monitor end, so a fresh manual login is required to run this short UI follow-up. No credentials or storage state were saved.
- PASS: corrected `scripts/qa-playwright-authenticated.mjs` parses with `node --check`. First run's report and three screenshots are retained in `D:\stockafm-backups\qa-authenticated\monitor-15m`.

## Urgent write/RLS audit continuation - 2026-12-13
- PASS (root cause): `useLogistica.handleTransitionBox` sent `PATCH cajas.estado='cancelada'`; remote RLS policy has only `USING` excluding terminal states, which also becomes the new-row check. That explains the observed HTTP 403. The legacy Firestore path also drops the cancellation reason on the Supabase branch.
- PASS: created fresh app-data backup before DDL at `D:\stockafm-backups\supabase-afm-stock-2026-12-13T10-14-06-166Z`. All 11 table file hashes match its manifest: 551 productos, 1,340 movimientos, 1,058 historial, 1 caja, 13 quarantine; remaining tables are empty or singleton config/counter. This is not a platform-complete Supabase backup.
- PASS (isolated): new migration `20261213101446_secure_box_cancellation_and_rpc_acl.sql` compiled and executed in the existing PGlite suite. It revokes anon/PUBLIC EXECUTE from the eight SECURITY DEFINER business RPCs and the stock-trigger function; preserves authenticated access to the app RPCs; and introduces `rpc_cancel_box` with empty search_path, identity validation, row lock, state/transfer/receipt checks, stable operation id, an audit event, and no stock or movement writes.
- PASS (PGlite): added synthetic prepared-box cancellation, same-operation retry, receive-after-cancel rejection, and received-box rejection. Stock and movement count remain unchanged. Suite reports all 9 RPC ACLs with anon denied and authenticated allowed, plus previous synthetic scenarios. This is not multi-session concurrency or hosted PostgREST/RLS-over-HTTP testing.
- PASS (frontend contract): `cancelSupabaseBox` sends the transactional RPC, uses a stable key from box id/version, includes the reason, validates the response, and maps authorization/operational failures to Spanish. Added three contract tests. Updated `useLogistica` to route cancellation through it; printing now checks errors and refreshes state.
- PASS: `npm test -- --reporter=dot` 19 files / 72 tests; `npm run typecheck`; `npm run build` (existing 561.57 kB Firebase chunk warning remains); `npm run test:pglite`; and fresh-backup restore into PGlite all pass. Restore matched all table counts and primary-key sets, stock sum 5,298, movement quantity sum 12,294, and product references.
- PASS (remote change authorized by mission): `supabase migration list --linked` showed exactly one pending migration. Applied only `20261213101446_secure_box_cancellation_and_rpc_acl.sql` to linked project `darxbcmazzshfyiyhnvb`. Remote catalog now confirms 9 SECURITY DEFINER business RPCs have `anon EXECUTE=false`, `authenticated EXECUTE=true`, and empty search_path; trigger guard has both client roles denied. `rpc_cancel_box` exists once with these permissions.
- PASS (remote post-check): products 551, movements 1,340, edit history 1,058, boxes 1. C-000001 remains `preparada`, received quantity 0, stock 40, product movement count 4. No commercial data was modified by the migration.
- PASS (dependency triage): `npm audit` still reports 18 findings (9 moderate, 7 high, 2 critical). Firebase, Vite and Vitest upgrades offered by audit are major-version changes; no broad upgrade was applied. `npm audit --omit=dev` reports 12 production dependency findings (6 moderate, 6 high, 0 critical). A safe non-breaking `websocket-driver` fix was applied only by the audit dry-run to the local install state; package manifests/lockfile are unchanged, so it is not a repository fix or deployed change.
- OPEN high-risk write paths from independent static review: transfer creation, draft create/delete/process, and physical-count create/save/reconcile still have callers that route to Firestore while Supabase is the active read backend. Product metadata edit omits duplicate-code checking and edit history; archive does not enforce zero stock; box edit lacks version/history guards; direct print error handling was fixed but remains a direct RLS PATCH. These paths were not modified in this stage and prevent an overall operational certification until migrated/tested or safely disabled. No Firebase fallback was invoked by this audit.
- OPEN static database risks: operation-id payload mismatches in movement/revert/receive/withdraw/reconcile/create-product; merge lock ordering and missing-primary validation; create-box item payload shape/received-quantity validation; reconcile lifecycle/null validation; client-provided audit identity; and text-parsed box linkage on receipt reversal. These require dedicated regression work; PGlite's previous happy-path approvals do not resolve them.
- OPEN: the current frontend fix has not yet been deployed or exercised against the authenticated production UI. No live cancellation was attempted (prohibited by mission). Recheck the release after safe commit/push and verify the owner-facing screen without submitting writes.
- Verdict at this point: **NO APTO for a blanket operational certification** while Supabase read views and Firestore write paths remain mixed. The isolated fix and security migration are verified; remaining critical paths need additional work.

## Continuación de publicación - 2026-12-13
- PASS: respaldo generado en `D:\stockafm-backups\supabase-afm-stock-2026-12-13T11-03-34-996Z`; hashes SHA-256 de las 11 tablas coinciden con el manifiesto.
- PASS: `20261213105113_harden_stock_operation_retries_and_identity.sql` aplicada al proyecto autorizado `darxbcmazzshfyiyhnvb`; `supabase migration list --linked` confirma que las migraciones locales y remotas están alineadas hasta `20261213105113`.
- PASS (contrato frontend): cancelación de cajas enruta a `rpc_cancel_box`, no hace PATCH a `cajas`; `cancelBox.test.ts` cubre RPC, clave estable de reintento, errores 42501 y respuesta inválida. Sin cancelación de C-000001 ni escrituras comerciales de prueba.
- PASS: build de producción ejecutado; mantiene advertencia conocida de chunk Firebase 561.57 kB.
- PASS: `git diff --check` no informa errores de whitespace.
- PENDING: consulta detallada del catálogo posterior a la migración; commit/push; despliegue Netlify y verificación de frontend publicado.
- PENDING: reversión inteligente con opción dejar caja pendiente o cancelarla; no está incorporada ni probada en esta revisión. No certificarla.

## 2026-12-13 · Reversión de recepciones y cierre de la prueba C-000001

- Netlify y GitHub coincidían en fa67d18. La API devolvió ready, deploy 6b1e7c7f8e6db6605c706828. HTTP 200 en la portada, index-DaSsJgRW.js, Logística y SW v27. El JS contenía rpc_cancel_box.
- Se encontró otro bloqueo en la cancelación. Una caja reparada puede conservar el ID de una entrada revertida. La validación ahora exige una compensación coherente para cada referencia y rechaza movimientos activos o inconsistentes.
- Se aplicó exclusivamente 20261213111028 al proyecto autorizado. La consulta previa identifica la recepción por historial o por el arreglo de la última recepción. La RPC vuelve a validar con bloqueos, compensa solo la entrada elegida y registra la decisión. Un error de cancelación deshace toda la transacción. Una referencia histórica ambigua o una recepción antigua sin evidencia estructurada requiere revisión.
- Para movimientos comunes se conserva la confirmación simple. Se bloqueó revertir unificaciones como si fueran salidas porque la compensación genérica no reconstruye los productos originales.
- Catálogo remoto verificado. Las 20 RPC tienen search_path vacío, sin EXECUTE para anon y con acceso authenticated. Los dos auxiliares internos están cerrados a ambos roles. Se revocó UPDATE directo de cajas. Las 11 tablas tienen RLS y las 16 políticas coinciden con el respaldo. El trigger de stock sigue activo.
- PASS en typecheck y build (continúa el aviso de tamaño de Firebase). Vitest aprobó los 76 casos previos y los 6 nuevos tras corregir la limpieza del mock en el archivo nuevo. PASS en npm run test:pglite para reintentos tardíos y conflictivos, doble reversión, permisos, varias recepciones, transferencias, reingreso, compensación histórica y fallo inyectado tras insertar la compensación.
- PASS en node scripts/test-receipt-ui-pglite.mjs con Chromium 360 × 740, React, hook, cliente Supabase y SQL en PGlite. Se probaron los dos botones, una entrada sin caja y la cancelación directa de una caja con referencia compensada. HTTP interceptado y Auth simulada. Sin prueba de concurrencia entre sesiones ni escrituras de ensayo en producción.
- Respaldos lógicos fuera de Git en D:\stockafm-backups, prefijo supabase-afm-stock-2026-12-13T. Previo 11-21-56-338Z y posterior 11-27-00-113Z. Se verificaron 11/11 hashes en cada uno, restauración lógica, claves, sumas y referencias. El previo incluye definiciones afectadas, permisos y políticas. No incluye la plataforma administrada completa.
- Por decisión expresa posterior del propietario, se ensayó sobre la restauración y luego se ejecutó en producción una transacción puntual fuera de las migraciones. Se canceló C-000001, se retiraron exclusivamente la entrada de prueba de 2 y su reversión de 2 y se restauró el puntero al movimiento anterior. Se mantuvo la historia de la caja y se agregó el evento de cancelación. El par solo se conserva en el respaldo previo. La comparación fila a fila verificó 1340 → 1338 movimientos, 551 productos, cantidades idénticas (5298 unidades en total, 40 en el producto), 1058 ediciones, una caja cancelada y cero referencias faltantes de movimientos a productos.
- Reversión técnica del despliegue ante fallos. Volver al frontend fa67d18 manteniendo la firma compatible de rpc_revert_movement. Para revertir SQL revisar functions.json, policies.json y grants.json previos en una transacción aislada antes de cambiar producción. La operación puntual de limpieza no forma parte del despliegue.

### Evidencia posterior al push del 13 de diciembre de 2026

- GitHub main y published_deploy de la API de Netlify coinciden en 3eff6e98b0a1bc2292c602111cbacfc94564b660. Deploy 6b1e81b07e3ffad7181f303b ready, publicado a las 11:30:09 UTC. HTTP 200 en portada y los 16 recursos JS/CSS, incluido index-DjPlNnHo.js con las dos opciones y las RPC. El navegador abrió el login sin errores de página ni respuestas HTTP de error y el SW alcanzó activated con afmstock-shell-v28.
- Se repitió la prueba móvil con los recursos efectivamente publicados, servidos en un origen aislado. Los clics en dejar pendiente, cancelar al revertir, revertir entrada común y cancelar desde Logística llegaron a PGlite y verificaron el estado persistido. Sesión simulada y llamadas HTTP interceptadas. No se usó una sesión comercial en esta prueba.
- Migraciones locales y remotas alineadas hasta 20261213111028. La cancelación y eliminación autorizadas de la prueba se verificaron en PostgreSQL y en ambos respaldos. Las dos filas anteriores a la prueba ya tenían campos históricos de stock en cero. Se conservaron tal como estaban.

## 2026-12-13 · Limpieza de pruebas y ajuste de etiquetas de operación

- El respaldo de las 18:01 identificó la caja cancelada C-000002 y solo dos movimientos de prueba, una recepción de 5 y su reversión. Se verificó referencia de compensación, stock 40, ausencia de movimientos dependientes y puntero de producto. Después del respaldo ejecuté SQL con precondiciones que quitó únicamente esos dos movimientos y la caja. El respaldo conserva las filas eliminadas.
- Al volver a consultar apareció C-000003, un borrador de prueba creado y cancelado, sin recepciones ni movimientos. El respaldo 18:05:17 registró cuatro productos, un solo evento de cancelación y fecha de creación coincidente con la prueba. Eliminé solo la caja luego de guardarla en el respaldo. Existencias y ledger no cambiaron.
- El respaldo posterior a ambas limpiezas, 18:05:57, tiene 11/11 hashes verificados, 551 productos, 1.338 movimientos, una caja (C-000001 cancelada), 5.298 unidades y 1.058 filas de historial.
- UX en progreso: retiré Preparar del panel lateral de escritorio. Cambié Ingreso directo por Ingreso rápido en Inicio, tutorial, ayuda y modo práctica. La barra inferior móvil mantiene Preparar como acceso rápido.
- Primer Vitest encontró un único fallo porque cambié el título del artículo utilizado por un test existente. Restauré el título y mantuve la explicación más clara. Repetición de typecheck, Vitest y build en curso.

- Vitest 82/82, typecheck, diff check y build aprobados con la UX. Build mantiene chunk Firebase 561.57 kB y muestra un aviso de import dinámico/static de client.ts ya usado por múltiples módulos.
- C3 fue retirada con SQL transaccional de una sola caja, protegido por id, código, estado, cuatro artículos sin recepciones, fecha del respaldo, sin traslado y sin movimientos. No se tocaron filas de productos o movimientos. C1 sigue cancelada, stock 40.
- Commit y verificación del nuevo deploy pendientes.

### Publicación de limpieza y UX · 13 de diciembre de 2026

- Comparación de respaldos identificó artefactos de prueba posteriores. Se eliminaron dos movimientos y caja C-000002 después de restaurar la referencia previa del producto. Se eliminó también el borrador cancelado C-000003, sin recepciones ni movimientos. No se alteraron productos, stock, retiros, traslados, conteos o movimientos al borrar C3.
- Estado actual y respaldo posterior 18:05:57-241Z. 551 productos, 1.338 movimientos, una caja (C-000001 cancelada), 5.298 unidades. Hashes 11/11 verificados.
- UX publicada. «Preparar» sale del panel lateral de escritorio. En Inicio se llama «Ingreso rápido» con contexto que aclara que se usa cuando llegó la mercadería y no pertenece a caja. Tutorial, ayuda y modo práctica usan el mismo nombre. Se conserva el acceso rápido «Preparar» de la barra inferior móvil.
- Tras conservar el título de artículo que utiliza el test existente, Vitest 82/82 y typecheck pasan. Build pasa. Avisos de compilación sobre import mixto del cliente y chunk Firebase permanecen.
- Commit 74b70802e96985f5f9ae95f6f3ac0cfa01974bc4 en main. Netlify API deploy 6b1edf4c6bc572710b67c554, commit coincidente, ready. HTML y JS 200. El bundle incluye «Ingreso rápido» y no incluye «Ingreso directo». SW servido reporta v28.


## 2026-12-13 · Jerarquía de acciones en Inicio

- Decisión visual: mantener «Preparar caja» como acción principal. Reordena mercadería sin tocar existencias y es el flujo seguro para preparar artículos. La entrada que altera existencias se mantiene secundaria.
- Se renombró la acción secundaria a «Sumar stock ahora». El texto avisa que aumenta existencias inmediatamente y corresponde a mercadería recibida fuera de una caja.
- Se renombraron las referencias de callback del componente como onQuickStockEntry para quitar «directo» del contrato. Tutorial, ayuda y modo práctica reflejan el efecto inmediato.
- PASS: typecheck, build, git diff --check, 82/82 Vitest.
- Publicación pendiente.

- Commit 2df7bef3232ab2f3a4c2cda8c9ee3899af826dc5 en main. Netlify API deploy 6b1ee486797d3f9f761c635e, ready y commit coincidente. Página, index y OperationsHomeView responden HTTP 200. El chunk publicado contiene «Sumar stock ahora» y ya no contiene «Ingreso rápido». SW permanece v28.

## Renovación visual local · 13 de diciembre de 2026

- Punto de recuperación creado como tag `checkpoint/ui-renovation-20261213`; cambios hechos en la rama local `codex/afm-ui-renovation`. Se preservó sin modificar el directorio preexistente `supabase/repairs/`.
- Inicio ahora presenta saludo por horario, estado real de conexión, ilustración SVG local del depósito, búsqueda principal, tres operaciones con jerarquía visual equivalente, señales explícitas sobre el efecto en existencias, actividad pendiente de cajas/traslados/recepciones parciales y métricas construidas con los productos recibidos por la app. Los indicadores navegan a los filtros de inventario.
- «Sumar stock ahora» abre antes un diálogo que pregunta si la mercadería ya está físicamente en el depósito y ofrece registrar el ingreso o preparar una caja. «Preparar caja» no altera existencias; el retiro informa que reduce stock al confirmar. Se retiró el FAB móvil genérico que abría una entrada sin esa aclaración y duplicaba botones dentro de los módulos.
- El lateral incorpora «Preparar caja», «Reportes y estadísticas» y «Modo práctica», a pedido del propietario. La barra inferior móvil se conserva. Se ajustaron el encabezado, campos compartidos, botones, diálogos para móvil, la pantalla de acceso (rótulo real AFM STOCK 4.0), áreas seguras móviles y movimiento reducido. Se preservaron los módulos y flujos existentes.
- Se agregó ilustración vectorial local `public/images/deposito-hero.svg` y se elevó el caché del Service Worker a `afmstock-shell-v29` para invalidar el shell previo al siguiente despliegue.
- PASS: prueba nueva `OperationsHomeView.test.tsx` cubre métricas, filtros, confirmación de ingreso físico, elección de preparar, búsqueda y acción de preparación independiente.
- PASS: Vitest completo, 21 archivos y 87/87 pruebas; `npm run typecheck`; `npm run build`; `git diff --check`.
- PASS: preview local Playwright con datos ficticios y sin conexión a servicios, a 320, 360, 390, 412, 768, 1024, 1366 y 1920 px. Sin desbordamiento horizontal ni errores de consola/página. El diálogo de confirmación también se verificó a 390 px. Capturas en `D:\stockafm-backups\ui-renovation-2026-12-13\home-<ancho>px.png`.
- El build sigue mostrando los avisos conocidos sobre el chunk Firebase de 561.57 kB y la importación dinámica/estática de `supabase/client.ts`. No se modificaron dependencias ni se eliminó Firebase.
- ALCANCE: esta revisión ejecutó la app de Inicio con datos de prueba en un harness local; las capturas no son una sesión autenticada real ni una certificación visual pantalla por pantalla de cada módulo. Los módulos existentes conservan sus pantallas y se benefician del shell y controles compartidos.
- Sin cambios a Supabase, RPC, RLS, migraciones o datos comerciales. Sin publicación, commit ni push en esta etapa. El build queda local en la rama indicada, pendiente de aprobación directa para publicar.


---

## Cierre de Continuidad — AFM STOCK v4.1.0 (2026-12-13)

- **Rama de trabajo:** `codex/afm-ui-renovation` (checkpoint previo de WIP en `b8425c5`; respaldo en `checkpoint/codex-wip-20261213`).
- **Extensión visual v4.1.0:** Se unificaron `MoreMenuView`, `StatisticsView`, `QualityCenterView`, `DuplicatesView`, `HelpGuideView` y `PracticeSandboxModal` con los tokens compartidos de `src/index.css` (`afm-module-head`, `afm-panel`, `afm-filter-row`, `afm-input`), áreas táctiles mínimas móviles (`min-h-11`), envoltura segura de textos (`[overflow-wrap:anywhere]`) y actualización de textos de versión `v3.0.0` -> `v4.1.0` en `HelpGuideView` y `helpGuideData.ts` (reemplazando `window.alert` por confirmación en línea).
- **Verificación multi-resolución (Playwright):**
  - 8 vistas (`inicio`, `mas`, `estadisticas`, `calidad`, `duplicados`, `ayuda`, `notas`, `practice`) × 8 anchos (`320, 360, 390, 412, 768, 1024, 1366, 1920` px) = **64 combinaciones**.
  - `0` errores de consola, `0` `pageerror`, `0` desbordamientos horizontales. Capturas guardadas fuera de Git en `D:\stockafm-backups\ui-renovation-v4.1.0\`.
- **Suite técnica integral tras edición final:**
  - `npm run typecheck`: OK (0 errores).
  - `npm test -- --reporter=dot`: 21 archivos, 90/90 pruebas aprobadas.
  - `npm run test:pglite`: PASS (reversión inteligente de recepciones `leave_pending`/`cancel`, cancelación histórica, 20 RPC ACLs, recepción 50 ítems, retiro múltiple, conciliación, unificación, 100 ops secuenciales, reparación sintética `C-000001`).
  - `npm run build`: `tsc -b && vite build` OK.
  - `git diff --check`: sin errores de formato ni marcadores de conflicto.
- **Integración y publicación:** Integrado en `main`, etiquetado `v4.1.0` y publicado en Netlify (`https://afmstockcarnevale.netlify.app`).


---

## Cierre v4.2.0 — Productividad, Usabilidad y Seguridad Operativa (2026-12-14)

- **Rama / Integración:** `feature/ux-productivity-v42` → `main`, tag `v4.2.0` (punto de recuperación: `checkpoint/pre-v42-20261214`).
- **Respaldo Supabase verificado:** `D:\stockafm-backups\supabase-afm-stock-2026-12-15T01-12-52-650Z` (551 productos, 1347 movimientos, 1073 historial_ediciones, 3 cajas, 2 retiros, 13 cuarentena).
- **Cambios principales:** UX-01 a UX-12 (confirmación modal para cancelar cajas, `historial_ediciones` leyendo desde Supabase con estados de carga/error/vacío, refresco inmediato de `MovementsView` tras mutaciones, preparación de cajas 2 columnas con `+1`/Enter y vista post-creación, inventario móvil compacto con panel desplegable de filtros avanzados, recepción física con `Recibido antes` y botón `Confirmar ingreso de N unidades`, `Sumar stock ahora` con stock resultante estimado y sin tutorial superpuesto, retiro múltiple 2 columnas, movimientos diferenciados con stock anterior→posterior, eliminación de H1 redundantes, persistencia por dispositivo de guías y toasts reubicados abajo a la derecha con errores persistentes).
- **Validación:** `tsc --noEmit` (0 errores), Vitest `24/24` archivos (`96/96` tests), `test:pglite` PASS, `vite build` OK, Playwright `320`–`1920` px (`0` overflows, `0` pageErrors), PWA `afmstock-shell-v31`.
- **Reporte final:** `UX_V42_FINAL_REPORT.md`.

---

## Cierre v4.3.0 — Supabase Native, Rendimiento y Eficiencia Operativa (2026-12-14)

- **Rama / Integración:** `feature/supabase-native-v43` → `main`, tag `v4.3.0` (punto de recuperación: `checkpoint/pre-v43-20261214`).
- **Respaldo Supabase pre-migración verificado (SHA-256):** `D:\stockafm-backups\supabase-afm-stock-2026-12-15T02-11-02-296Z` (551 productos, 1347 movimientos, 1073 historial_ediciones, 3 cajas, 2 retiros, 13 cuarentena).
- **Cambios principales:**
  - Ingreso Directo Múltiple Atómico: migración SQL `20261215000000_multi_direct_income_rpc.sql` aplicada (`ingresos_directos`, `contadores.ingreso_seq`, `rpc_confirm_multi_direct_income` con locks determinísticos, idempotencia sensible a payload y 1–50 productos) + `MultiDirectIncomeModal`.
  - Supabase Native: eliminación completa de `firebase` en frontend (`-74` paquetes npm, `-561.57 kB` raw / `-132.73 kB` gzip), paginación nativa en `useMovimientos`, 0 imports Firebase en `src/`.
  - Rendimiento y PWA: `SearchEngine` con caché `WeakMap` + Levenshtein 2 filas (`8.3×` a `12.9×` más rápido entre 551 y 20.000 SKUs), lazy loading de `ThermalReceiptModal`/`PracticeSandboxModal`/`ProductHistoryModal`, PWA `afmstock-shell-v32`.
- **Validación:** `tsc --noEmit` (0 errores), Vitest `24/24` archivos (`93/93` tests), `test:pglite` PASS (21 RPC ACLs), simulación 3 empleados `scripts/simulate-workday-pglite.mjs` PASS (135 ops / 216 movimientos), `npm audit --omit=dev` (0 vulnerabilidades), `vite build` OK (`-39.9%` JS inicial), Playwright 8 resoluciones (`320`–`1920` px, 0 errores, 0 overflows, 0 requests Firebase).
- **Documentación:** `V43_FINAL_REPORT.md`, `V43_PROGRESS.md`, `PERFORMANCE_BEFORE_AFTER.md`, `SUPABASE_NATIVE_ARCHITECTURE.md`, `OPERATIVE_CERTIFICATION.md`, `HARDWARE_CHECKLIST.md`.

---

## Cierre v4.3.1 — Certificación Final de Estabilidad (2026-12-14)

- **Commit / Tag / Deploy:** `main` @ `d8d53b7`, tag `v4.3.1`, Netlify deploy `6b20aea23905187bd140b22e` (`state: ready`, `commit_ref` coincidente, `/sw.js` = `afmstock-shell-v33`).
- **Defecto comprobado y corregido:** Paginación de movimientos usaba `lt('created_at')` sin desempate determinístico, pudiendo omitir filas con `created_at` idéntico dentro de lotes transaccionales. Corregido con keyset compuesto `(created_at DESC, id DESC)` + PostgREST `.or(...)` en `inventorySupabaseService.ts` y `useMovimientos.ts`.
- **Verificaciones ejecutadas:**
  - Vitest `25/25` archivos (`95/95` tests, incluye `useMovimientos.pagination.test.ts` + reconciliación documentada de `96 → 93 → 95`).
  - Actualización PWA real en Chromium (`afmstock-shell-v31` → `afmstock-shell-v33`): **PASS**.
  - Prueba continua de estabilidad de 30 minutos sobre producción solo lectura (`D:\stockafm-backups\v43-stability-30m.json`): **PASS** (Heap `2.61 → 1.90 MB`, `0` requests post-carga, `0` Firebase, `0` errores).
  - Consumo Supabase Free (`supabase inspect db`): **PASS** (`14 MB / 500 MB`, `2.8%`, hit rate `1.00`).
  - Concurrencia multi-conexión real: **BLOCKED** (sin Docker/PostgreSQL local instalado; PGlite monoconexión **PASS**).
  - Sesión 30 min autenticada Realtime, Xprinter física y cámara QR física: **NOT TESTED** (guía física en `HARDWARE_CHECKLIST.md`).

---

## Cierre v4.3.2 — Optimización de Experiencia Operativa (2026-12-19)

- **Rama / Integración:** `feature/ux-operativa-v432` → `main`, tag `v4.3.2` (checkpoint previo: `checkpoint/pre-v432-20261219` @ `fafca4e`).
- **Alcance:** Solo frontend/UX (sin cambios en Supabase, RPC, RLS ni migraciones; Inicio, navegación e identidad visual intactos).
- **Métricas reales antes → después (Playwright aislado, `D:\stockafm-backups\UX-OPERATIVA-V432\`):**
  - Carrito escritorio (`1366×768`, 20 ítems): `323 px` (`3,7` filas) → **`445 px` (`6,2` filas visibles, `+67,6%`)**.
  - Pie fijo móvil (`360/390/412 px`): `187 px` → **`61 / 61 / 55 px` (`-67,4%` a `-70,6%`)**.
  - Espacio útil móvil con teclado `280 px` (`360×740`): `208 px` → **`334 px` (`+60,6%`)**.
  - `Retirar mercadería`: nueva pantalla post-confirmación (`Registrar otro retiro`, `Ver movimientos`, `Finalizar`) + validación inline de exceso de stock y cambios concurrentes.
  - Desbordamiento horizontal (`320/360/390/412 px`): `0` | Errores de consola/página: `0` / `0`.
- **Validación técnica:** `npm run typecheck` (0 errores), Vitest `26/26` archivos (`97/97` tests), `npm run test:pglite` PASS, `npm run build` OK, PWA `afmstock-shell-v35`.
- **Nota de respaldo:** Respaldo SHA-256 previo intacto en `D:\stockafm-backups\supabase-afm-stock-2026-12-15T02-11-02-296Z`; nuevo respaldo CLI en esta sesión retornó HTTP 403 por permisos/sesión CLI (`v4.3.2` no ejecuta cambios de BD).
