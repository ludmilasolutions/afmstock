import { describe, it, expect } from 'vitest';
import { DATA_BACKEND, isSupabaseConfigured } from './client';

describe('Supabase Client Configuration (Supabase Native)', () => {
  it('opera exclusivamente con Supabase como único backend operativo', () => {
    expect(DATA_BACKEND).toBe('supabase');
  });

  it('expone isSupabaseConfigured como booleano seguro sin lanzar error en carga', () => {
    expect(typeof isSupabaseConfigured).toBe('boolean');
  });
});
