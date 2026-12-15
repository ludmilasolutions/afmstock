import { describe, it, expect, beforeEach, vi } from 'vitest';
import { hasSeenAutoGuide, markAutoGuideSeen, resetAllAutoGuides } from './tutorialsData';

describe('tutorialsData auto-guides persistence per device (UX-09)', () => {
  beforeEach(() => {
    localStorage.clear();
    resetAllAutoGuides();
  });

  it('persiste el progreso de preparar-caja y recibir-mercaderia por dispositivo y permite reiniciarlo', async () => {
    expect(hasSeenAutoGuide('preparar-caja')).toBe(false);
    expect(hasSeenAutoGuide('recibir-mercaderia')).toBe(false);

    markAutoGuideSeen('preparar-caja');
    markAutoGuideSeen('recibir-mercaderia');
    expect(hasSeenAutoGuide('preparar-caja')).toBe(true);
    expect(hasSeenAutoGuide('recibir-mercaderia')).toBe(true);

    // Tras recargar la página, siguen recordadas en el dispositivo para no molestar
    vi.resetModules();
    const reloaded = await import('./tutorialsData');
    expect(reloaded.hasSeenAutoGuide('preparar-caja')).toBe(true);
    expect(reloaded.hasSeenAutoGuide('recibir-mercaderia')).toBe(true);

    // Al reiniciar guías vuelven a quedar disponibles
    reloaded.resetAllAutoGuides();
    expect(reloaded.hasSeenAutoGuide('preparar-caja')).toBe(false);
    expect(reloaded.hasSeenAutoGuide('recibir-mercaderia')).toBe(false);
  });
});
