#!/usr/bin/env node
/**
 * AFM STOCK — Restauración de Respaldo EXCLUSIVAMENTE en Firebase Emulator Local
 *
 * Verifica los hashes SHA-256 del manifest.json y carga los documentos en el emulador
 * local (127.0.0.1:8080). Bloquea físicamente cualquier destino que no sea localhost.
 *
 * Uso:
 *   node scripts/restore-emulator.mjs <ruta-al-directorio-de-backup>
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const EMULATOR_HOST = 'http://127.0.0.1:8080';

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

async function main() {
  const backupDir = process.argv[2];
  if (!backupDir) {
    throw new Error('Uso: node scripts/restore-emulator.mjs <ruta-directorio-backup>');
  }

  if (!EMULATOR_HOST.startsWith('http://127.0.0.1:') && !EMULATOR_HOST.startsWith('http://localhost:')) {
    throw new Error('BLOQUEO DE SEGURIDAD: Este script solo puede restaurar sobre el emulador local.');
  }

  const manifestPath = path.join(backupDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`No se encontró manifest.json en ${backupDir}`);
  }

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const projectId = manifest.projectId || 'ferreteria-sistema';

  console.log(`[Restore Emulator] Verificando integridad SHA-256 de ${backupDir}...`);

  for (const [col, info] of Object.entries(manifest.collections || {})) {
    const filePath = path.join(backupDir, info.file);
    const actualHash = sha256File(filePath);
    if (actualHash !== info.sha256) {
      throw new Error(`Fallo de integridad SHA-256 en ${info.file}. Esperado: ${info.sha256}, Actual: ${actualHash}`);
    }
    const docs = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    let restored = 0;

    for (const doc of docs) {
      const url = `${EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/${col}/${encodeURIComponent(doc.id)}`;
      const res = await fetch(url, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer owner',
        },
        body: JSON.stringify({ fields: doc.fields || {} }),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Error restaurando ${col}/${doc.id} (${res.status}): ${text}`);
      }
      restored++;
    }

    console.log(`  ✓ ${col}: ${restored}/${info.count} documentos restaurados en emulador local.`);
  }

  console.log('[Restore Emulator] Restauración en emulador completada exitosamente.');
}

main().catch((err) => {
  console.error('[Restore Emulator] Error:', err.message);
  process.exit(1);
});
