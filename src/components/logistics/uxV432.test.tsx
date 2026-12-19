import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BoxFormModal } from './BoxFormModal';
import { MultiWithdrawalModal } from './MultiWithdrawalModal';
import { ToastProvider } from '@/context/ToastContext';
import type { Producto } from '@/types/product';

const fixtureProducts: Producto[] = [
  { id: 'p1', codigo: 'ILU-01', nombre: 'Lámpara LED 7W fría', marca: 'Candela', cantidad: 48, stockMinimo: 5 },
  { id: 'p2', codigo: 'ILU-02', nombre: 'Lámpara LED 7W fría', marca: 'Bright', cantidad: 10, stockMinimo: 5 },
  { id: 'p3', codigo: 'ILU-03', nombre: 'Lámpara Galponera 40W', marca: 'Sica', cantidad: 0, stockMinimo: 5 },
];

describe('AFM STOCK v4.3.2 — Optimización Operativa (Preparar Caja y Retiro Múltiple)', () => {
  it('Preparar caja: oculta stock distractor, permite +1/+5/+10, muestra "En lista: N", permite borrar y reescribir cantidad y ocultar observaciones', async () => {
    const onCreateBox = vi.fn().mockResolvedValue({ id: 'b1', codigo: 'C-000101' });
    render(
      <ToastProvider>
        <BoxFormModal
          isOpen={true}
          onClose={vi.fn()}
          products={fixtureProducts}
          boxToEdit={null}
          onCreateBox={onCreateBox}
          onUpdateBox={vi.fn()}
        />
      </ToastProvider>
    );

    // No debe haber campo de cantidad visible antes de seleccionar un producto
    expect(screen.queryByLabelText(/Cantidad personalizada/i)).not.toBeInTheDocument();

    // Observaciones colapsadas por defecto
    expect(screen.queryByPlaceholderText(/Caja frágil/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /\+ Agregar observación/i }));
    expect(screen.getByPlaceholderText(/Caja frágil/i)).toBeInTheDocument();

    // Buscar producto sin stock (Sica, cantidad 0): debe poder agregarse y NO mostrar badge "Stock: 0"
    const search = screen.getByLabelText(/Buscar producto/i);
    fireEvent.change(search, { target: { value: 'lampara' } });
    expect(screen.queryByText(/Stock:\s*48/i)).not.toBeInTheDocument();

    // Sumar +5 de Candela (primer resultado) y luego volver a buscar para sumar +10 de Sica (stock 0)
    fireEvent.click(screen.getAllByRole('button', { name: /Sumar 5 de Lámpara LED 7W fría/i })[0]);
    fireEvent.change(search, { target: { value: 'lampara' } });
    // Indicador "En lista: 5" visible en resultados al buscar de nuevo
    expect(screen.getByText(/En lista:\s*5/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sumar 10 de Lámpara Galponera 40W/i }));

    // Borrar completamente el campo numérico del carrito y reescribir 12
    const qtyInput = screen.getByLabelText(/Cantidad de Lámpara LED 7W fría/i) as HTMLInputElement;
    fireEvent.change(qtyInput, { target: { value: '' } });
    expect(qtyInput.value).toBe('');
    expect(screen.getByRole('button', { name: /Confirmar Preparación/i })).toBeDisabled();

    fireEvent.change(qtyInput, { target: { value: '12' } });
    expect(qtyInput.value).toBe('12');
    expect(screen.getByRole('button', { name: /Confirmar Preparación/i })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: /Confirmar Preparación/i }));
    await waitFor(() => expect(onCreateBox).toHaveBeenCalledTimes(1));
    expect(onCreateBox.mock.calls[0][0].items).toEqual([
      expect.objectContaining({ productoId: 'p1', cantidadEsperada: 12 }),
      expect.objectContaining({ productoId: 'p3', cantidadEsperada: 10 }),
    ]);
  });

  it('Retiro múltiple: muestra error inline al exceder stock, reacciona a cambios concurrentes y muestra pantalla post-confirmación', async () => {
    const onConfirmWithdrawal = vi.fn().mockResolvedValue({ id: 'ret_1', codigo: 'R-000042' });
    const onViewMovements = vi.fn();

    const { rerender } = render(
      <ToastProvider>
        <MultiWithdrawalModal
          isOpen={true}
          onClose={vi.fn()}
          products={fixtureProducts}
          onConfirmWithdrawal={onConfirmWithdrawal}
          onViewMovements={onViewMovements}
        />
      </ToastProvider>
    );

    const search = screen.getByLabelText(/Buscar producto/i);
    fireEvent.change(search, { target: { value: 'bright' } });
    fireEvent.click(screen.getByRole('button', { name: /Sumar 5 de Lámpara LED 7W fría/i }));

    // Intentar escribir 25 cuando solo hay 10 disponibles -> NO ignora, muestra error inline y bloquea confirmación
    const qtyInput = screen.getByLabelText(/Cantidad a retirar de Lámpara LED 7W fría/i) as HTMLInputElement;
    fireEvent.change(qtyInput, { target: { value: '25' } });
    expect(qtyInput.value).toBe('25');
    expect(screen.getByText(/Supera el stock disponible \(disponibles: 10 u\.\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirmar Retiro/i })).toBeDisabled();

    // Corregir a 6
    fireEvent.change(qtyInput, { target: { value: '6' } });
    expect(screen.getByRole('button', { name: /Confirmar Retiro/i })).toBeEnabled();

    // Simular cambio concurrente: otro dispositivo baja el stock de p2 de 10 a 4
    const updatedProducts = fixtureProducts.map((p) => (p.id === 'p2' ? { ...p, cantidad: 4 } : p));
    rerender(
      <ToastProvider>
        <MultiWithdrawalModal
          isOpen={true}
          onClose={vi.fn()}
          products={updatedProducts}
          onConfirmWithdrawal={onConfirmWithdrawal}
          onViewMovements={onViewMovements}
        />
      </ToastProvider>
    );
    expect(screen.getByText(/Supera el stock disponible \(disponibles: 4 u\.\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Confirmar Retiro/i })).toBeDisabled();

    // Ajustar a 4 y confirmar -> pantalla post-confirmación
    fireEvent.change(qtyInput, { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Retiro/i }));

    await waitFor(() => expect(onConfirmWithdrawal).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('heading', { name: /Retiro R-000042 confirmado/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Registrar otro retiro/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ver movimientos/i }));
    expect(onViewMovements).toHaveBeenCalledTimes(1);
  });
});
