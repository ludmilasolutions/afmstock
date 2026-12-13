import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthUserChange,
  loginWithEmail,
  requestPasswordReset,
  logoutUser,
} from '@/services/authService';
import { DATA_BACKEND, getSupabaseClient } from '@/services/supabase/client';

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
    if (DATA_BACKEND === 'supabase') {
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

      supabase.auth.getSession().then(({ data }) => applyUser(data.session?.user));
      const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => applyUser(session?.user));
      return () => sub.subscription.unsubscribe();
    }

    const unsubscribe = onAuthUserChange((firebaseUser) => {
      setUser(firebaseUser ? { uid: firebaseUser.uid, email: firebaseUser.email } : null);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const login = async (email: string, pass: string) => {
    if (DATA_BACKEND === 'supabase') {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
      if (error) throw new Error(error.message);
      return;
    }
    await loginWithEmail(email, pass);
  };

  const resetPassword = async (email: string) => {
    if (DATA_BACKEND === 'supabase') {
      const supabase = getSupabaseClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) throw new Error(error.message);
      return;
    }
    await requestPasswordReset(email);
  };

  const logout = async () => {
    if (DATA_BACKEND === 'supabase') {
      const supabase = getSupabaseClient();
      await supabase.auth.signOut();
      return;
    }
    await logoutUser();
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
