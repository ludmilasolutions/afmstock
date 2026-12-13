import { describe, it, expect } from 'vitest';
import { formatFirestoreError, isQuotaExceededError } from './firestoreErrors';

describe('firestoreErrors — Protección de cuota Spark', () => {
  it('detecta resource-exhausted y HTTP 429 con mensaje claro y seguro', () => {
    expect(isQuotaExceededError({ code: 'resource-exhausted' })).toBe(true);
    expect(isQuotaExceededError(new Error('HTTP Error: 429, Quota exceeded'))).toBe(true);
    expect(isQuotaExceededError(new Error('Error genérico'))).toBe(false);

    const msg = formatFirestoreError({ code: 'resource-exhausted' });
    expect(msg).toContain('límite de uso');
    expect(msg).toContain('No se confirmó ninguna modificación de stock');
  });

  it('devuelve mensaje claro ante fallos de red/unavailable', () => {
    const msg = formatFirestoreError({ code: 'unavailable' });
    expect(msg).toContain('Sin conexión estable');
  });
});
