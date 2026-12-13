import { describe, it, expect } from 'vitest';
import { DATA_BACKEND, isSupabaseConfigured } from './client';

describe('Supabase Client & Feature Flag', () => {
  it('mantiene Firebase como backend por defecto hasta activar VITE_DATA_BACKEND=supabase', () => {
    expect(DATA_BACKEND).toBe('firebase');
    expect(typeof isSupabaseConfigured).toBe('boolean');
  });
});
