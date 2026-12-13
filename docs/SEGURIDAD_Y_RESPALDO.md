# Guía de Seguridad, Respaldo y Entorno Seguro — AFM STOCK (Misión 01.1)

## 1. Modelo Definitivo de Autorización

- **Cuenta única compartida** para todos los empleados del depósito (permite sesiones simultáneas en PC y celulares).
- **Sin roles diferenciados** ni identificación individual por empleado.
- **Autorización por UID de Firebase** directamente en `firestore.rules` (`isAuthorizedAccount()`), sin lecturas extra a Firestore (óptimo para Plan Spark gratuito).
- **Registro público eliminado** de la interfaz; **recuperación de contraseña** habilitada con mensajes neutros anti-enumeración.
- **Bloqueo total** a usuarios no autenticados, cuentas anónimas y cualquier cuenta cuyo UID no sea el autorizado.

## 2. Entorno Local Seguro y Pruebas Reales de Reglas

### Ejecutar pruebas reales de `firestore.rules` contra Firestore Emulator
```bash
firebase emulators:exec --only firestore --project ferreteria-sistema "node scripts/test-firestore-rules.mjs"
```

### Desarrollo local aislado con emuladores
1. Copiá `.env.example` a `.env.local` y activá `VITE_USE_FIREBASE_EMULATOR=true`.
2. Iniciá los emuladores: `firebase emulators:start --project ferreteria-sistema`.
3. Iniciá la app: `npm run dev` (aparecerá el indicador **`EMULADOR LOCAL`** en el encabezado).

## 3. Respaldo y Recuperación (Plan Spark — Gratuito)

```bash
# 1. Autenticar gcloud una sola vez (solo lectura)
gcloud auth login

# 2. Ejecutar respaldo completo fuera del repositorio Git
node scripts/backup-firestore.mjs --project=ferreteria-sistema

# 3. Validar restauración exclusivamente en el emulador local
firebase emulators:exec --only firestore --project ferreteria-sistema "node scripts/restore-emulator.mjs ../stockafm-backups/<CARPETA_BACKUP>"
```

## 4. Procedimiento Controlado de Publicación

1. Confirmar el **UID exacto de la cuenta compartida** y colocarlo en `firestore.rules`.
2. Ejecutar el respaldo real completo (`node scripts/backup-firestore.mjs`) y validar su restauración en emulador.
3. Ejecutar pruebas reales de reglas (`test-firestore-rules.mjs`), `npm run typecheck`, `npm test` y `npm run build`.
4. Desplegar reglas e índices:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes --project ferreteria-sistema
   ```
5. Integrar `feature/m01-security-backup` en `main` y hacer `push` (Netlify despliega automáticamente).
6. **Rollback inmediato:** restaurar versión anterior de reglas desde Firebase Console (*Firestore > Reglas > Historial de versiones*) en < 30 segundos y/o revertir deploy en Netlify.
