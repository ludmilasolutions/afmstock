import React, { createContext, useContext, useEffect, useState } from 'react';
import { getSupabaseClient, isSupabaseConfigured } from '@/services/supabase/client';

export interface AppAuthUser {
  uid: string;
  email: string | null;
}

interface AuthContextType {
  user: AppAuthUser | null;
  loading: boolean;
  login: (email: string, pass: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AppAuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    const supabase = getSupabaseClient();
    const applyUser = (u: { id: string; email?: string | null } | null | undefined) => {
      setUser((prev) => {
        if (!u) return null;
        const nextEmail = u.email ?? null;
        if (prev && prev.uid === u.id && prev.email === nextEmail) return prev;
        return { uid: u.id, email: nextEmail };
      });
      setLoading(false);
    };

    supabase.auth
      .getSession()
      .then(({ data }) => applyUser(data.session?.user))
      .catch(() => setLoading(false));

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) =>
      applyUser(session?.user)
    );
    return () => sub.subscription.unsubscribe();
  }, []);

  const login = async (email: string, pass: string) => {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password: pass,
    });
    if (error) throw new Error(error.message);
  };

  const resetPassword = async (email: string) => {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) throw new Error(error.message);
  };

  const logout = async () => {
    const supabase = getSupabaseClient();
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, resetPassword, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe ser usado dentro de un AuthProvider');
  }
  return context;
};
