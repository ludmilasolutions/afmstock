import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MultiDirectIncomeModal } from './MultiDirectIncomeModal';
import { ToastProvider } from '@/context/ToastContext';
import type { Producto } from '@/types/product';

const sampleProducts: Producto[] = [
  { id: 'p1', codigo: 'PRD-001', nombre: 'Lámpara LED 7W fría', marca: 'Candela', cantidad: 10, stockMinimo: 5 },
  { id: 'p2', codigo: 'PRD-002', nombre: 'Lámpara LED 7W fría', marca: 'Bright', cantidad: 4, stockMinimo: 5 },
  { id: 'p3', codigo: 'PRD-003', nombre: 'Mecha 8mm', marca: 'Bosch', cantidad: 0, stockMinimo: 2 },
];

function renderModal(overrides: Partial<React.ComponentProps<typeof MultiDirectIncomeModal>> = {}) {
  const onConfirmIncome = overrides.onConfirmIncome || vi.fn().mockResolvedValue({
    id: 'inc_1',
    codigo: 'I-000001',
    itemCount: 2,
    totalUnits: 6,
    idempotent: false,
    results: [
      {
        productoId: 'p1',
        productoNombre: 'Lámpara LED 7W fría',
        productoCodigo: 'PRD-001',
        productoMarca: 'Candela',
        cantidad: 5,
        stockAnterior: 10,
        stockPosterior: 15,
        movimientoId: 'inc_1_0',
      },
      {
        productoId: 'p2',
        productoNombre: 'Lámpara LED 7W fría',
        productoCodigo: 'PRD-002',
        productoMarca: 'Bright',
        cantidad: 1,
        stockAnterior: 4,
        stockPosterior: 5,
        movimientoId: 'inc_1_1',
      },
    ],
  });
  const onClose = overrides.onClose || vi.fn();
  const onViewMovements = overrides.onViewMovements || vi.fn();

  render(
    <ToastProvider>
      <MultiDirectIncomeModal
        isOpen={true}
        onClose={onClose}
        products={sampleProducts}
        onConfirmIncome={onConfirmIncome}
        onViewMovements={onViewMovements}
        {...overrides}
      />
    </ToastProvider>
  );

  return { onConfirmIncome, onClose, onViewMovements };
}

describe('MultiDirectIncomeModal', () => {
  it('muestra advertencias claras, agrega múltiples productos y confirma atómicamente', async () => {
    const { onConfirmIncome, onViewMovements } = renderModal();

    expect(screen.getByText(/Registrá mercadería que ya está físicamente en el depósito/i)).toBeInTheDocument();
    expect(screen.getByText(/Esta operación aumenta inmediatamente el stock del depósito/i)).toBeInTheDocument();

    const searchInput = screen.getByLabelText(/Buscar producto/i);
    fireEvent.change(searchInput, { target: { value: 'lampara candela' } });

    const quickAddBtn = await screen.findByRole('button', { name: /Sumar 1 de Lámpara LED 7W fría/i });
    fireEvent.click(quickAddBtn);

    // Subir cantidad del primer producto a 5
    const qtyInput = screen.getByLabelText(/Cantidad a ingresar de Lámpara LED 7W fría/i);
    fireEvent.change(qtyInput, { target: { value: '5' } });

    // Agregar segundo producto de otra marca
    fireEvent.change(searchInput, { target: { value: 'lampara bright' } });
    const quickAddBtn2 = await screen.findByRole('button', { name: /Sumar 1 de Lámpara LED 7W fría/i });
    fireEvent.click(quickAddBtn2);

    const confirmBtn = screen.getByRole('button', { name: /Confirmar ingreso de 6 unidades/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => expect(onConfirmIncome).toHaveBeenCalledTimes(1));
    const callArg = (onConfirmIncome as any).mock.calls[0][0];
    expect(callArg.items).toEqual([
      { productoId: 'p1', cantidad: 5 },
      { productoId: 'p2', cantidad: 1 },
    ]);
    expect(callArg.operationId).toMatch(/^inc_/);

    // Pantalla post-confirmación con resultados reales del servidor
    expect(await screen.findByText(/Ingreso I-000001 confirmado en el depósito/i)).toBeInTheDocument();
    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Registrar otro ingreso/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ver movimientos/i }));
    expect(onViewMovements).toHaveBeenCalledTimes(1);
  });

  it('conserva el mismo operationId ante fallo de red para reintento idempotente', async () => {
    const onConfirmIncome = vi
      .fn()
      .mockRejectedValueOnce(new Error('Sin conexión'))
      .mockResolvedValueOnce({
        id: 'inc_ok',
        codigo: 'I-000002',
        itemCount: 1,
        totalUnits: 1,
        idempotent: false,
        results: [
          {
            productoId: 'p3',
            productoNombre: 'Mecha 8mm',
            productoCodigo: 'PRD-003',
            productoMarca: 'Bosch',
            cantidad: 1,
            stockAnterior: 0,
            stockPosterior: 1,
            movimientoId: 'inc_ok_0',
          },
        ],
      });

    renderModal({ onConfirmIncome });

    fireEvent.change(screen.getByLabelText(/Buscar producto/i), { target: { value: 'mecha' } });
    fireEvent.click(await screen.findByRole('button', { name: /Sumar 1 de Mecha 8mm/i }));

    const confirmBtn = screen.getByRole('button', { name: /Confirmar ingreso de 1 unidad/i });
    fireEvent.click(confirmBtn);
    await waitFor(() => expect(onConfirmIncome).toHaveBeenCalledTimes(1));

    // Reintentar tras fallo: debe conservar el mismo operationId
    fireEvent.click(confirmBtn);
    await waitFor(() => expect(onConfirmIncome).toHaveBeenCalledTimes(2));

    const firstOpId = onConfirmIncome.mock.calls[0][0].operationId;
    const secondOpId = onConfirmIncome.mock.calls[1][0].operationId;
    expect(firstOpId).toBe(secondOpId);
  });
});
