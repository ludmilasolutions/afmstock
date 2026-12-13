import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Firestore Security Rules (Misión 02 — Integrity & getAfter)', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesContent = fs.readFileSync(rulesPath, 'utf8');

  it('prohíbe wildcard permisivo y aplica denegación por defecto', () => {
    expect(rulesContent).toContain("rules_version = '2';");
    expect(rulesContent).not.toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if request\.auth != null/);
    expect(rulesContent).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  });

  it('exige movimiento atómico verificado con getAfter() ante cualquier cambio de stock', () => {
    expect(rulesContent).toContain('function hasValidAtomicMovement(productoId)');
    expect(rulesContent).toContain('getAfter(movPath).data');
    expect(rulesContent).toContain('movAfter.stockAnterior == resource.data.cantidad');
    expect(rulesContent).toContain('movAfter.stockPosterior == request.resource.data.cantidad');
  });

  it('prohíbe eliminación física de productos y movimientos', () => {
    const prodBlock = rulesContent.split('match /productos/{productoId}')[1]?.split('match /movimientos')[0] || '';
    const movBlock = rulesContent.split('match /movimientos/{movimientoId}')[1]?.split('match /historialEdiciones')[0] || '';
    expect(prodBlock).toContain('allow delete: if false;');
    expect(movBlock).toContain('allow delete: if false;');
  });

  it('garantiza inmutabilidad estricta en historialEdiciones y bloqueo de usuarios', () => {
    const historyBlock = rulesContent.split('match /historialEdiciones/{historialId}')[1]?.split('match /borradores')[0] || '';
    const usuariosBlock = rulesContent.split('match /usuarios/{userId}')[1]?.split('match /{document=**}')[0] || '';
    expect(historyBlock).toContain('allow update, delete: if false;');
    expect(usuariosBlock).toContain('allow read, write: if false;');
  });
});
