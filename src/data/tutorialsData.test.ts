import { describe, it, expect, beforeEach, vi } from 'vitest';
import { hasSeenAutoGuide, markAutoGuideSeen, resetAllAutoGuides } from './tutorialsData';

describe('tutorialsData auto-guides persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    resetAllAutoGuides();
  });

  it('mantiene preparar-caja y recibir-mercaderia activos en cada entrada/recarga aunque localStorage tenga historial previo', async () => {
    localStorage.setItem(
      'afm_auto_guides_seen_v1',
      JSON.stringify(['preparar-caja', 'recibir-mercaderia', 'ingreso-rapido'])
    );

    expect(hasSeenAutoGuide('preparar-caja')).toBe(false);
    expect(hasSeenAutoGuide('recibir-mercaderia')).toBe(false);
    expect(hasSeenAutoGuide('ingreso-rapido')).toBe(true);

    // Dentro de la misma visita de página se marca para no repetir en loop
    markAutoGuideSeen('preparar-caja');
    markAutoGuideSeen('recibir-mercaderia');
    expect(hasSeenAutoGuide('preparar-caja')).toBe(true);
    expect(hasSeenAutoGuide('recibir-mercaderia')).toBe(true);

    // Simular recarga completa de la página (módulo recién cargado)
    vi.resetModules();
    const reloaded = await import('./tutorialsData');
    expect(reloaded.hasSeenAutoGuide('preparar-caja')).toBe(false);
    expect(reloaded.hasSeenAutoGuide('recibir-mercaderia')).toBe(false);
    expect(reloaded.hasSeenAutoGuide('ingreso-rapido')).toBe(true);
  });
});
