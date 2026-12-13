# Guía de Seguridad, Respaldo y Entorno Seguro — AFM STOCK

## 1. Entorno Local Seguro con Firebase Emulators

Para desarrollar y probar sin tocar nunca la base de datos de producción (`ferreteria-sistema`):

1. Copiá `.env.example` a `.env.local` y activá:
   ```env
   VITE_USE_FIREBASE_EMULATOR=true
   ```
2. Iniciá los emuladores locales (Auth en `:9099`, Firestore en `:8080`, UI en `:4000`):
   ```bash
   firebase emulators:start --project ferreteria-sistema
   ```
3. En otra terminal, iniciá la aplicación:
   ```bash
   npm run dev
   ```
   Verás el indicador visual **`EMULADOR LOCAL`** en el encabezado superior de la aplicación.

## 2. Respaldo y Recuperación (Plan Spark — Gratuito)

### Crear un respaldo de solo lectura (fuera del repositorio)
```bash
# 1. Autenticar gcloud una sola vez (solo lectura)
gcloud auth login

# 2. Ejecutar respaldo hacia ../stockafm-backups (fuera de Git)
node scripts/backup-firestore.mjs --project=ferreteria-sistema
```
El script genera una carpeta con fecha/hora, un archivo JSON por cada colección (`productos`, `movimientos`, `historialEdiciones`, `borradores`, `usuarios`), copia `firestore.rules` y `firestore.indexes.json`, y crea `manifest.json` con conteos y hashes **SHA-256**.

### Validar restauración exclusivamente en el emulador local
```bash
node scripts/restore-emulator.mjs ../stockafm-backups/backup-ferreteria-sistema-<FECHA>
```
Este script verifica todos los hashes SHA-256 antes de cargar y está bloqueado físicamente para escribir **únicamente** en `127.0.0.1:8080`.

## 3. Procedimiento Seguro de Publicación (Misión 01)

> **NO** activar `firestore.rules` en producción antes de completar el Paso 2.

1. **Respaldo previo obligatorio:** ejecutar `node scripts/backup-firestore.mjs` y verificar `manifest.json`.
2. **Poblar `usuarios/{uid}` en Firestore:** crear el documento correspondiente para cada uno de los empleados legítimos existentes con `{ email, nombre, rol: "admin" | "operador", activo: true }`.
3. **Deshabilitar registro público y cuentas anónimas en Firebase Console:**
   - En *Authentication > Settings > User actions*, deshabilitar la creación de cuentas por el cliente (o gestionar altas solo desde consola).
   - Evaluar y revocar las 2 cuentas anónimas existentes si no corresponden a operación real.
4. **Desplegar `firestore.rules` y `firestore.indexes.json`:**
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes --project ferreteria-sistema
   ```
5. **Mergear `feature/m01-security-backup` a `main`** para que Netlify publique el frontend sin botón de registro público y con recuperación de contraseña.
6. **Rollback inmediato si algún empleado pierde acceso:** restaurar la versión anterior de reglas desde Firebase Console (*Firestore > Reglas > Historial de versiones*) en < 30 segundos, sin pérdida de datos.
