import React, { useState } from 'react';
import { version } from '../../../package.json';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Button } from '@/components/common/Button';
import { Input } from '@/components/common/Input';
import { Package, LogIn, Lock, Mail, ShieldCheck, KeyRound, ArrowLeft } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login, resetPassword } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (mode === 'reset') {
      if (!email.trim()) {
        showToast('Ingresá tu correo electrónico', 'warning');
        return;
      }
      try {
        setLoading(true);
        await resetPassword(email.trim());
        // Mensaje neutro para evitar enumeración de cuentas existentes
        showToast(
          'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.',
          'success'
        );
        setMode('login');
      } catch (err: any) {
        if (err.code === 'auth/invalid-email') {
          showToast('Ingresá un correo electrónico válido', 'warning');
        } else if (err.code === 'auth/too-many-requests') {
          showToast('Demasiados intentos. Esperá unos minutos antes de reintentar.', 'error');
        } else {
          // Evitar revelar si el usuario existe o no (anti-enumeración)
          showToast(
            'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña.',
            'success'
          );
          setMode('login');
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!email.trim() || !password) {
      showToast('Por favor completá todos los campos', 'warning');
      return;
    }

    try {
      setLoading(true);
      await login(email.trim(), password);
      showToast('Sesión iniciada correctamente', 'success');
    } catch (err: any) {
      console.error(err);
      let msg = 'No se pudo iniciar sesión. Verificá tus credenciales.';
      if (
        err.code === 'auth/wrong-password' ||
        err.code === 'auth/invalid-credential' ||
        err.code === 'auth/user-not-found'
      ) {
        // Mensaje unificado para impedir enumeración de cuentas
        msg = 'Correo o contraseña incorrectos.';
      } else if (err.code === 'auth/user-disabled') {
        msg = 'Esta cuenta se encuentra deshabilitada. Consultá al administrador.';
      } else if (err.code === 'auth/too-many-requests') {
        msg = 'Demasiados intentos fallidos. Intentá nuevamente en unos minutos.';
      } else if (err.code === 'auth/network-request-failed') {
        msg = 'Error de conexión. Verificá tu acceso a internet.';
      }
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="afm-login-screen min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl p-6 sm:p-8 shadow-2xl border border-slate-100 flex flex-col items-center">
        {/* Logo */}
        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white flex items-center justify-center shadow-lg shadow-indigo-600/30 mb-4">
          <Package className="w-8 h-8" />
        </div>

        <h1 className="text-2xl font-black text-slate-900 tracking-tight">AFM STOCK <span className="text-sm font-semibold text-indigo-700">v{version}</span></h1>
        <p className="text-xs text-slate-500 font-semibold mb-6 flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
          {mode === 'login' ? 'Acceso Restringido al Depósito' : 'Recuperar Contraseña'}
        </p>

        <form onSubmit={handleSubmit} className="w-full flex flex-col gap-3.5">
          <Input
            label="Correo Electrónico"
            type="email"
            autoComplete="username"
            required
            placeholder="usuario@dominio.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            leftIcon={<Mail className="w-4 h-4" />}
          />

          {mode === 'login' && (
            <Input
              label="Contraseña"
              type="password"
              autoComplete="current-password"
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              leftIcon={<Lock className="w-4 h-4" />}
            />
          )}

          <Button
            type="submit"
            loading={loading}
            icon={mode === 'login' ? <LogIn className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}
            className="w-full mt-2"
          >
            {mode === 'login' ? 'Ingresar al Depósito' : 'Enviar enlace de recuperación'}
          </Button>

          <div className="text-center mt-3 pt-3 border-t border-slate-100">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => setMode('reset')}
                className="text-xs text-slate-600 hover:text-indigo-600 font-medium transition-colors cursor-pointer"
              >
                ¿Olvidaste tu contraseña? Recuperar acceso
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMode('login')}
                className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-indigo-600 font-medium transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Volver al inicio de sesión
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
