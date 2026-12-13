import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  onAuthUserChange,
  loginWithEmail,
  requestPasswordReset,
  logoutUser,
  fetchUserProfile,
} from '@/services/authService';
import { UserProfile, UserRole } from '@/types/user';

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  isAdmin: boolean;
  isAuthorized: boolean;
  loading: boolean;
  login: (email: string, pass: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthUserChange(async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const userProfile = await fetchUserProfile(firebaseUser.uid);
        setProfile(userProfile);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const login = async (email: string, pass: string) => {
    await loginWithEmail(email, pass);
  };

  const resetPassword = async (email: string) => {
    await requestPasswordReset(email);
  };

  const logout = async () => {
    await logoutUser();
  };

  const role: UserRole = profile?.rol ?? 'operador';
  const isAdmin = Boolean(profile?.activo && profile.rol === 'admin');
  // En transición: si existe perfil, requiere activo=true; si aún no se migraron perfiles,
  // no bloquea cuentas legítimas hasta activar reglas estrictas en Firestore.
  const isAuthorized = Boolean(user && (!profile || profile.activo));

  return (
    <AuthContext.Provider
      value={{ user, profile, role, isAdmin, isAuthorized, loading, login, resetPassword, logout }}
    >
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
