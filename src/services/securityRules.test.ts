import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeUserRole } from '@/types/user';
import { fetchUserProfile } from '@/services/authService';
import * as firestore from 'firebase/firestore';

vi.mock('firebase/firestore', async () => {
  const actual = await vi.importActual<typeof import('firebase/firestore')>('firebase/firestore');
  return {
    ...actual,
    doc: vi.fn((_db, col, id) => ({ path: `${col}/${id}` })),
    getDoc: vi.fn(),
  };
});

describe('Security Rules & Authorization Model Tests', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesContent = fs.readFileSync(rulesPath, 'utf8');

  it('las reglas candidatas de Firestore existen y prohíben wildcard permisivo', () => {
    expect(rulesContent).toContain("rules_version = '2';");
    expect(rulesContent).not.toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if request\.auth != null/);
    expect(rulesContent).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  });

  it('protege la colección usuarios contra autoasignación y escalada de privilegios', () => {
    expect(rulesContent).toContain('match /usuarios/{userId}');
    expect(rulesContent).toContain('allow create, update: if isAdmin()');
    expect(rulesContent).toContain('allow delete: if isAdmin() && request.auth.uid != userId;');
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

  it('restringe la eliminación física de productos únicamente a administradores', () => {
    const prodBlock = rulesContent.split('match /productos/{productoId}')[1]?.split('match /movimientos')[0] || '';
    expect(prodBlock).toContain('allow delete: if isAdmin();');
  });

  it('normaliza correctamente roles históricos y nuevos', () => {
    expect(normalizeUserRole('admin')).toBe('admin');
    expect(normalizeUserRole('operador')).toBe('operador');
    expect(normalizeUserRole('usuario')).toBe('operador');
    expect(normalizeUserRole(undefined)).toBe('operador');
  });

  it('fetchUserProfile devuelve null para usuario no autorizado (sin documento en usuarios)', async () => {
    vi.mocked(firestore.getDoc).mockResolvedValueOnce({
      exists: () => false,
    } as any);

    const profile = await fetchUserProfile('uid_no_autorizado', {} as any);
    expect(profile).toBeNull();
  });

  it('fetchUserProfile interpreta correctamente perfil de administrador y de operador inactivo', async () => {
    vi.mocked(firestore.getDoc).mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ email: 'admin@carnevale.com', rol: 'admin', activo: true }),
    } as any);

    const adminProfile = await fetchUserProfile('uid_admin', {} as any);
    expect(adminProfile?.rol).toBe('admin');
    expect(adminProfile?.activo).toBe(true);

    vi.mocked(firestore.getDoc).mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ email: 'baja@carnevale.com', rol: 'operador', activo: false }),
    } as any);

    const disabledProfile = await fetchUserProfile('uid_baja', {} as any);
    expect(disabledProfile?.activo).toBe(false);
  });
});
