import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider } from '@/context/ToastContext';
import { resetAllAutoGuides } from '@/data/tutorialsData';
import { App } from './App';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { uid: 'test-uid', email: 'ferreteriacarnevale@gmail.com' },
    loading: false,
    login: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock('@/hooks/useProductos', () => ({
  useProductos: () => ({
    products: [
      {
        id: 'p-1',
        codigo: 'PRD-0001',
        nombre: 'Lámpara 7W fría',
        marca: 'Candela',
        cantidad: 15,
        archivado: false,
      },
    ],
    loading: false,
    addProduct: vi.fn(),
    editProduct: vi.fn(),
    adjustStock: vi.fn(),
    archiveProduct: vi.fn(),
    restoreProduct: vi.fn(),
    mergeProducts: vi.fn(),
  }),
}));

vi.mock('@/hooks/useMovimientos', () => ({
  useMovimientos: () => ({
    movements: [],
    loading: false,
    hasMore: false,
    loadingMore: false,
    loadMoreMovements: vi.fn(),
    addMovement: vi.fn(),
    revertMovement: vi.fn(),
  }),
}));

vi.mock('@/hooks/useBorradores', () => ({
  useBorradores: () => ({
    drafts: [],
    loading: false,
    createDraft: vi.fn(),
    removeDraft: vi.fn(),
    processDraft: vi.fn(),
  }),
}));

vi.mock('@/hooks/useLogistica', () => ({
  useLogistica: () => ({
    boxes: [],
    refreshSupabaseLogistics: vi.fn(async () => {}),
    transfers: [],
    withdrawals: [],
    createBox: vi.fn(async () => ({ id: 'b-1', codigo: 'C-000099' })),
    updateBoxItems: vi.fn(),
    transitionBoxStatus: vi.fn(),
    recordBoxPrintRequest: vi.fn(),
    createTransfer: vi.fn(),
    receiveBoxItems: vi.fn(),
    confirmMultiWithdrawal: vi.fn(async () => ({ id: 'r-1', codigo: 'R-000099' })),
  }),
}));

vi.mock('@/hooks/useOperations', () => ({
  useOperations: () => ({
    config: {
      sectores: [{ id: 'sector_1', nombre: 'Sector 1' }],
      diasCajaPendienteAlerta: 3,
      diasBorradorAntiguoAlerta: 5,
      stockBajoDefecto: 5,
    },
    counts: [],
    activeAlerts: [],
    dismissAlert: vi.fn(),
    restoreAllAlerts: vi.fn(),
  }),
}));

describe('App quick actions and per-load interactive guides', () => {
  beforeEach(() => {
    window.scrollTo = vi.fn();
    localStorage.clear();
    resetAllAutoGuides();
  });

  it('abre Preparar caja con su guía interactiva sin cambiar el fondo a Recibir mercadería', async () => {
    // Simular que el usuario ya vio ambas guías en visitas anteriores
    localStorage.setItem('afm_auto_guides_seen_v1', JSON.stringify(['preparar-caja', 'recibir-mercaderia']));

    render(
      <ToastProvider>
        <App />
      </ToastProvider>
    );

    const main = await screen.findByRole('main');
    expect(main).toHaveAttribute('data-section', 'inicio');

    // Abrir "Preparar caja" desde la barra lateral
    const prepareButtons = screen.getAllByRole('button', { name: /Preparar caja/i });
    fireEvent.click(prepareButtons[0]);

    expect(await screen.findByText('Preparar Nueva Caja')).toBeInTheDocument();
    expect(await screen.findByRole('dialog', { name: 'Preparar mercadería en la ferretería' })).toBeInTheDocument();
    expect(screen.getByText('Preparás cajas antes de enviarlas')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('data-section', 'inicio');
    expect(screen.queryByText('Logística del depósito')).not.toBeInTheDocument();

    // Saltar guía interactiva y verificar que Preparar Nueva Caja sigue abierto sobre Inicio
    fireEvent.click(screen.getByRole('button', { name: 'Saltar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Preparar mercadería en la ferretería' })).not.toBeInTheDocument();
    });
    expect(screen.getByText('Preparar Nueva Caja')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('data-section', 'inicio');

    // Cerrar el modal y verificar que sigue en Inicio
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => {
      expect(screen.queryByText('Preparar Nueva Caja')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('main')).toHaveAttribute('data-section', 'inicio');

    // Abrir "Retirar mercadería" tampoco abre Recibir en el fondo
    const withdrawButtons = screen.getAllByRole('button', { name: /Retirar mercadería/i });
    fireEvent.click(withdrawButtons[0]);

    expect(await screen.findByText('Retiro Múltiple del Depósito')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('data-section', 'inicio');
    expect(screen.queryByText('Logística del depósito')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => {
      expect(screen.queryByText('Retiro Múltiple del Depósito')).not.toBeInTheDocument();
    });

    // "Recibir mercadería" sí navega a Logística y activa su guía interactiva
    const receiveButtons = screen.getAllByRole('button', { name: /Recibir mercadería/i });
    fireEvent.click(receiveButtons[0]);

    expect(await screen.findByText('Logística del depósito', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('data-section', 'logistica');
    expect(await screen.findByRole('dialog', { name: 'Recibir mercadería en el depósito' })).toBeInTheDocument();
  }, 15000);
});
