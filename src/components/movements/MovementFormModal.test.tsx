import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MovementFormModal } from './MovementFormModal';
import { ToastProvider } from '@/context/ToastContext';
import { Producto } from '@/types/product';

const mockProducts: Producto[] = [
  { id: 'prod_1', codigo: 'PROD-0001', nombre: 'Tornillo Phillips 1/2"', cantidad: 20, stockMinimo: 5 },
];

describe('MovementFormModal Component', () => {
  it('permite borrar el campo de cantidad y escribir libremente un número en entradas y salidas', async () => {
    const handleSubmit = vi.fn().mockResolvedValue(undefined);
    const handleClose = vi.fn();

    render(
      <ToastProvider>
        <MovementFormModal
          isOpen={true}
          onClose={handleClose}
          products={mockProducts}
          defaultType="entrada"
          physicalEntryConfirmed
          preselectedProduct={mockProducts[0]}
          onSubmit={handleSubmit}
        />
      </ToastProvider>
    );

    const qtyInput = screen.getByLabelText(/Cantidad/i);
    // Inicia vacío (sin 1 predefinido bloqueante)
    expect(qtyInput).toHaveValue(null);

    // Escribir 15, luego borrar completamente y escribir 7
    fireEvent.change(qtyInput, { target: { value: '15' } });
    expect(qtyInput).toHaveValue(15);

    fireEvent.change(qtyInput, { target: { value: '' } });
    expect(qtyInput).toHaveValue(null);

    fireEvent.change(qtyInput, { target: { value: '7' } });
    expect(qtyInput).toHaveValue(7);

    fireEvent.click(screen.getByRole('button', { name: /Registrar Entrada/i }));

    await waitFor(() => {
      expect(handleSubmit).toHaveBeenCalledWith({
        productoId: 'prod_1',
        tipo: 'entrada',
        cantidad: 7,
        nota: undefined,
        operationId: expect.stringMatching(/^mov_/),
      });
    });

    await waitFor(() => {
      expect(handleClose).toHaveBeenCalled();
    });
  });

  it('valida stock insuficiente en salidas con la cantidad ingresada', async () => {
    const handleSubmit = vi.fn().mockResolvedValue(undefined);

    render(
      <ToastProvider>
        <MovementFormModal
          isOpen={true}
          onClose={vi.fn()}
          products={mockProducts}
          defaultType="salida"
          preselectedProduct={mockProducts[0]}
          onSubmit={handleSubmit}
        />
      </ToastProvider>
    );

    const qtyInput = screen.getByLabelText(/Cantidad/i);
    fireEvent.change(qtyInput, { target: { value: '25' } });
    expect(qtyInput).toHaveValue(25);

    fireEvent.click(screen.getByRole('button', { name: /Registrar Salida/i }));

    expect(handleSubmit).not.toHaveBeenCalled();
    expect(await screen.findByText(/Stock insuficiente/i)).toBeInTheDocument();
  });

  it('puede preparar una caja antes de enviar un ingreso desde Movimientos', () => {
    const onSubmit = vi.fn();
    const onPrepareBox = vi.fn();
    const onClose = vi.fn();
    render(
      <ToastProvider>
        <MovementFormModal isOpen onClose={onClose} products={mockProducts}
          preselectedProduct={mockProducts[0]} onPrepareBox={onPrepareBox} onSubmit={onSubmit} />
      </ToastProvider>
    );
    fireEvent.change(screen.getByLabelText(/Cantidad/i), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Registrar entrada/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent('¿La mercadería ya se encuentra físicamente en el depósito?');
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /No, preparar caja/i }));
    expect(onPrepareBox).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('mantiene la cantidad al volver y evita envíos dobles al confirmar una entrada', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(
      <ToastProvider>
        <MovementFormModal isOpen onClose={onClose} products={mockProducts}
          preselectedProduct={mockProducts[0]} onSubmit={onSubmit} />
      </ToastProvider>
    );
    fireEvent.change(screen.getByLabelText(/Cantidad/i), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /Registrar entrada/i }));
    fireEvent.click(screen.getByRole('button', { name: /Volver a editar/i }));
    expect(screen.getByLabelText(/Cantidad/i)).toHaveValue(3);
    fireEvent.click(screen.getByRole('button', { name: /Registrar entrada/i }));
    const confirm = screen.getByRole('button', { name: /Sí, registrar ingreso/i });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ productoId: 'prod_1', tipo: 'entrada', cantidad: 3 }));
  });
});
