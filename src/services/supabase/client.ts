import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type DataBackend = 'firebase' | 'supabase';

export const DATA_BACKEND: DataBackend =
  import.meta.env.VITE_DATA_BACKEND === 'supabase' ? 'supabase' : 'firebase';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase no está configurado (faltan VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY).');
  }
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return client;
}
