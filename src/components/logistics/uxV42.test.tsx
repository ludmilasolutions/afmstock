import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ToastProvider } from '@/context/ToastContext';
import { LogisticsView } from '@/pages/LogisticsView';
import { BoxFormModal } from './BoxFormModal';
import { BoxReceiveModal } from './BoxReceiveModal';
import { classifyMovementVisual } from '@/utils/movementVisuals';
import type { Producto } from '@/types/product';
import type { CajaLogistica } from '@/types/logistics';

const sampleProducts: Producto[] = [
  { id: 'p-1', codigo: 'PRD-0001', nombre: 'Lámpara LED 7W fría', marca: 'Candela', cantidad: 20, stockMinimo: 5, ubicacion: 'A1' },
  { id: 'p-2', codigo: 'PRD-0002', nombre: 'Lámpara LED 7W fría', marca: 'Bright', cantidad: 0, stockMinimo: 5, ubicacion: 'A2' },
];

const sampleBox: CajaLogistica = {
  id: 'box-1',
  codigo: 'C-000101',
  estado: 'en_traslado',
  version: 1,
  items: [
    { productoId: 'p-1', productoNombre: 'Lámpara LED 7W fría', productoCodigo: 'PRD-0001', productoMarca: 'Candela', cantidadEsperada: 10, cantidadRecibida: 2 },
    { productoId: 'p-2', productoNombre: 'Lámpara LED 7W fría', productoCodigo: 'PRD-0002', productoMarca: 'Bright', cantidadEsperada: 6, cantidadRecibida: 0 },
  ],
};

describe('AFM STOCK v4.2.0 UX & Safety Regressions', () => {
  it('UX-01: exige confirmación explícita antes de cancelar una caja pendiente', async () => {
    const onTransitionBox = vi.fn(async () => {});
    const pendingBox: CajaLogistica = {
      ...sampleBox,
      id: 'box-2',
      codigo: 'C-000202',
      estado: 'preparada',
      items: [{ ...sampleBox.items[0], cantidadRecibida: 0 }],
    };

    render(
      <ToastProvider>
        <LogisticsView
          products={sampleProducts}
          boxes={[pendingBox]}
          transfers={[]}
          withdrawals={[]}
          onCreateBox={vi.fn(async () => ({ id: 'x', codigo: 'C-1' }))}
          onUpdateBox={vi.fn(async () => {})}
          onTransitionBox={onTransitionBox}
          onPrintRequest={vi.fn(async () => {})}
          onCreateTransfer={vi.fn(async () => ({ id: 't', codigo: 'T-1' }))}
          onReceiveBox={vi.fn(async () => 'op')}
          onConfirmWithdrawal={vi.fn(async () => ({ id: 'r', codigo: 'R-1' }))}
        />
      </ToastProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText('¿Querés cancelar esta caja?')).toBeInTheDocument();
    expect(screen.getByText('Se quitará de las operaciones pendientes y quedará registrada en el historial.')).toBeInTheDocument();
    expect(onTransitionBox).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar caja' }));
    await waitFor(() => {
      expect(onTransitionBox).toHaveBeenCalledTimes(1);
    });
    expect(onTransitionBox).toHaveBeenCalledWith('box-2', 'cancelada', 'Cancelada desde logística');
  });

  it('UX-02: permite agregado rápido +1, muestra marca en carrito y pantalla post-preparación', async () => {
    const onCreateBox = vi.fn(async () => ({ id: 'box-new', codigo: 'C-000300' }));
    const onPrintCreatedBox = vi.fn();
    const onViewBoxes = vi.fn();

    render(
      <ToastProvider>
        <BoxFormModal
          isOpen
          onClose={vi.fn()}
          products={sampleProducts}
          onCreateBox={onCreateBox}
          onUpdateBox={vi.fn(async () => {})}
          onPrintCreatedBox={onPrintCreatedBox}
          onViewBoxes={onViewBoxes}
        />
      </ToastProvider>
    );

    fireEvent.change(screen.getByPlaceholderText(/Nombre, marca o código/i), { target: { value: 'Bright' } });
    fireEvent.click(screen.getByRole('button', { name: /Sumar 1 de Lámpara LED 7W fría/i }));

    expect(screen.getByText(/Productos seleccionados \(1\/50\)/i)).toBeInTheDocument();
    expect(screen.getByText('Bright')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar Preparación' }));
    expect(await screen.findByText('C-000300')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Imprimir etiqueta' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver caja' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preparar otra caja' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Finalizar' })).toBeInTheDocument();
  });

  it('UX-04: muestra recibido antes, pendiente y botón descriptivo con unidades exactas', () => {
    render(
      <ToastProvider>
        <BoxReceiveModal isOpen onClose={vi.fn()} box={sampleBox} onConfirmReceive={vi.fn(async () => 'op')} />
      </ToastProvider>
    );

    expect(screen.getByText(/Recibido antes:/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Seleccionar todos/i }));
    // 8 pendientes de p-1 + 6 pendientes de p-2 = 14 unidades
    expect(screen.getByRole('button', { name: 'Confirmar ingreso de 14 unidades' })).toBeInTheDocument();
  });

  it('UX-07: clasifica visualmente recepción de caja, ingreso directo, conteo físico, ajuste, retiro y reversión', () => {
    expect(classifyMovementVisual({ id: '1', productoId: 'p', productoNombre: 'A', tipo: 'entrada', cantidad: 5, nota: 'Recepción caja C-000101', fecha: '' }).label).toBe('Recepción de caja');
    expect(classifyMovementVisual({ id: '2', productoId: 'p', productoNombre: 'A', tipo: 'entrada', cantidad: 5, nota: 'Remito 123', fecha: '' }).label).toBe('Ingreso directo');
    expect(classifyMovementVisual({ id: '3', productoId: 'p', productoNombre: 'A', tipo: 'salida', cantidad: 2, fecha: '' }).label).toBe('Retiro');
    expect(classifyMovementVisual({ id: '4', productoId: 'p', productoNombre: 'A', tipo: 'ajuste_positivo', cantidad: 3, nota: 'Conteo físico CF-000010', fecha: '' }).label).toBe('Conteo físico');
    expect(classifyMovementVisual({ id: '5', productoId: 'p', productoNombre: 'A', tipo: 'ajuste_negativo', cantidad: 1, nota: 'Rotura', fecha: '' }).label).toBe('Ajuste');
    expect(classifyMovementVisual({ id: '6', productoId: 'p', productoNombre: 'A', tipo: 'reversion', cantidad: 5, fecha: '' }).label).toBe('Reversión');
  });
});
