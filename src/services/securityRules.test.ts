import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Firestore Security Rules (Single Shared Account Model)', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesContent = fs.readFileSync(rulesPath, 'utf8');

  it('prohíbe wildcard permisivo y aplica denegación por defecto', () => {
    expect(rulesContent).toContain("rules_version = '2';");
    expect(rulesContent).not.toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if request\.auth != null/);
    expect(rulesContent).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  });

  it('autoriza exclusivamente por UID con correo no vacío (bloquea anónimos y cuentas no autorizadas)', () => {
    expect(rulesContent).toContain('function isAuthorizedAccount()');
    expect(rulesContent).toContain('request.auth.token.email != null');
    expect(rulesContent).toContain('request.auth.uid in [');
  });

  it('bloquea completamente la colección usuarios desde el cliente (impide autoautorización)', () => {
    const usuariosBlock = rulesContent.split('match /usuarios/{userId}')[1]?.split('match /{document=**}')[0] || '';
    expect(usuariosBlock).toContain('allow read, write: if false;');
  });

  it('valida cantidades no negativas en productos y positivas en movimientos', () => {
    expect(rulesContent).toContain('function isNonNegativeNumber(val)');
    expect(rulesContent).toContain('isNonNegativeNumber(request.resource.data.cantidad)');
    expect(rulesContent).toContain('isPositiveNumber(request.resource.data.cantidad)');
    expect(rulesContent).toContain('allow update: if false;');
  });

  it('garantiza inmutabilidad estricta en historialEdiciones', () => {
    const historyBlock = rulesContent.split('match /historialEdiciones/{historialId}')[1]?.split('match /borradores')[0] || '';
    expect(historyBlock).toContain('allow update, delete: if false;');
  });
});
