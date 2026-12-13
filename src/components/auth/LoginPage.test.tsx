import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { LoginPage } from './LoginPage';
import { ToastProvider } from '@/context/ToastContext';

const mockLogin = vi.fn();
const mockResetPassword = vi.fn();

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    profile: null,
    role: 'operador',
    isAdmin: false,
    isAuthorized: false,
    loading: false,
    login: mockLogin,
    resetPassword: mockResetPassword,
    logout: vi.fn(),
  }),
}));

describe('LoginPage Security & Auth Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('no expone ningún botón ni enlace de registro público de cuentas', () => {
    render(
      <ToastProvider>
        <LoginPage />
      </ToastProvider>
    );

    expect(screen.queryByText(/Registrarse/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Crear Cuenta/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ingresar al Depósito/i })).toBeInTheDocument();
  });

  it('inicia sesión correctamente con credenciales válidas', async () => {
    mockLogin.mockResolvedValueOnce(undefined);

    render(
      <ToastProvider>
        <LoginPage />
      </ToastProvider>
    );

    fireEvent.change(screen.getByLabelText(/Correo Electrónico/i), {
      target: { value: 'operador@ferreteria.com' },
    });
    fireEvent.change(screen.getByLabelText(/Contraseña/i), {
      target: { value: 'Secreta123' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Ingresar al Depósito/i }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith('operador@ferreteria.com', 'Secreta123');
    });
  });

  it('evita enumeración de cuentas mostrando el mismo mensaje ante user-not-found y wrong-password', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockLogin.mockRejectedValueOnce({ code: 'auth/user-not-found' });

    render(
      <ToastProvider>
        <LoginPage />
      </ToastProvider>
    );

    fireEvent.change(screen.getByLabelText(/Correo Electrónico/i), {
      target: { value: 'inexistente@ferreteria.com' },
    });
    fireEvent.change(screen.getByLabelText(/Contraseña/i), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Ingresar al Depósito/i }));

    expect(await screen.findByText('Correo o contraseña incorrectos.')).toBeInTheDocument();

    mockLogin.mockRejectedValueOnce({ code: 'auth/wrong-password' });
    fireEvent.click(screen.getByRole('button', { name: /Ingresar al Depósito/i }));

    expect(await screen.findByText('Correo o contraseña incorrectos.')).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it('permite solicitar recuperación de contraseña con mensaje neutro anti-enumeración', async () => {
    mockResetPassword.mockResolvedValueOnce(undefined);

    render(
      <ToastProvider>
        <LoginPage />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Olvidaste tu contraseña/i }));
    expect(screen.getByText(/Recuperar Contraseña/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Correo Electrónico/i), {
      target: { value: 'empleado@ferreteria.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Enviar enlace de recuperación/i }));

    await waitFor(() => {
      expect(mockResetPassword).toHaveBeenCalledWith('empleado@ferreteria.com');
    });

    expect(
      await screen.findByText(/Si el correo está registrado, recibirás un enlace/i)
    ).toBeInTheDocument();
  });
});
