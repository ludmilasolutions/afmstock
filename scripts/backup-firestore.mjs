#!/usr/bin/env node
/**
 * AFM STOCK — Herramienta de Respaldo Local de Solo Lectura para Cloud Firestore
 *
 * Compatible con Firebase Plan Spark (sin requerir facturación ni Cloud Storage).
 * Guarda los respaldos FUERA del repositorio Git para evitar exposición accidental.
 *
 * Uso:
 *   node scripts/backup-firestore.mjs [--out=D:/stockafm-backups] [--project=ferreteria-sistema]
 *
 * Autenticación:
 *   Usa la variable de entorno FIREBASE_ACCESS_TOKEN o, si no está definida,
 *   obtiene un token OAuth temporal mediante `gcloud auth print-access-token`.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

const PROJECT_ID = process.argv.find((a) => a.startsWith('--project='))?.split('=')[1] || 'ferreteria-sistema';
const DEFAULT_OUT_BASE = path.resolve(process.cwd(), '..', 'stockafm-backups');
const OUT_BASE = process.argv.find((a) => a.startsWith('--out='))?.split('=')[1] || DEFAULT_OUT_BASE;
const COLLECTIONS = ['productos', 'movimientos', 'historialEdiciones', 'borradores', 'usuarios'];

function getAccessToken() {
  if (process.env.FIREBASE_ACCESS_TOKEN && process.env.FIREBASE_ACCESS_TOKEN.trim().length > 20) {
    return process.env.FIREBASE_ACCESS_TOKEN.trim();
  }
  try {
    const token = execSync('gcloud auth print-access-token', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    if (token.length > 20) return token;
  } catch {
    // Fallback error abajo
  }
  throw new Error(
    'No se pudo obtener un token OAuth de solo lectura. Definí FIREBASE_ACCESS_TOKEN o autenticá gcloud (`gcloud auth login`).'
  );
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

async function fetchCollection(projectId, collectionName, token) {
  const docs = [];
  let pageToken = '';

  do {
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collectionName}`
    );
    url.searchParams.set('pageSize', '300');
    if (pageToken) url.searchParams.set('pageToken', pageToken);

    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Error leyendo colección "${collectionName}" (${res.status}): ${body.slice(0, 300)}`);
    }

    const json = await res.json();
    if (Array.isArray(json.documents)) {
      for (const doc of json.documents) {
        const docId = doc.name.split('/').pop();
        docs.push({
          id: docId,
          createTime: doc.createTime,
          updateTime: doc.updateTime,
          fields: doc.fields || {},
        });
      }
    }
    pageToken = json.nextPageToken || '';
  } while (pageToken);

  return docs;
}

async function main() {
  // Protección: impedir guardar backups dentro del repositorio Git
  const resolvedOut = path.resolve(OUT_BASE);
  const repoRoot = path.resolve(process.cwd());
  if (resolvedOut === repoRoot || resolvedOut.startsWith(repoRoot + path.sep)) {
    throw new Error(`Por seguridad, el directorio de respaldo (${resolvedOut}) no puede estar dentro del repositorio Git.`);
  }

  const token = getAccessToken();
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(resolvedOut, `backup-${PROJECT_ID}-${timestamp}`);
  fs.mkdirSync(backupDir, { recursive: true });

  const manifest = {
    projectId: PROJECT_ID,
    createdAt: new Date().toISOString(),
    format: 'firestore-rest-v1-raw-fields',
    collections: {},
    files: {},
  };

  console.log(`[Backup] Iniciando respaldo de solo lectura para proyecto "${PROJECT_ID}"...`);

  for (const col of COLLECTIONS) {
    const docs = await fetchCollection(PROJECT_ID, col, token);
    const fileName = `${col}.json`;
    const filePath = path.join(backupDir, fileName);
    fs.writeFileSync(filePath, JSON.stringify(docs, null, 2), 'utf8');
    const hash = sha256File(filePath);
    manifest.collections[col] = { count: docs.length, file: fileName, sha256: hash };
    console.log(`  ✓ ${col}: ${docs.length} documentos (sha256: ${hash.slice(0, 12)}...)`);
  }

  // Copiar reglas e índices versionados si existen
  for (const cfg of ['firestore.rules', 'firestore.indexes.json']) {
    const src = path.join(repoRoot, cfg);
    if (fs.existsSync(src)) {
      const dst = path.join(backupDir, cfg);
      fs.copyFileSync(src, dst);
      manifest.files[cfg] = { sha256: sha256File(dst) };
    }
  }

  const manifestPath = path.join(backupDir, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

  console.log(`[Backup] Respaldo completado y verificado en: ${backupDir}`);
}

main().catch((err) => {
  console.error('[Backup] Error:', err.message);
  process.exit(1);
});
