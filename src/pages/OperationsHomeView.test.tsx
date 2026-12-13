import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OperationsHomeView } from './OperationsHomeView';

const setup = () => {
  const onQuickPrepare = vi.fn();
  const onQuickReceive = vi.fn();
  const onQuickWithdraw = vi.fn();
  const onQuickStockEntry = vi.fn();
  const onNavigateStockFilter = vi.fn();
  const onViewProduct = vi.fn();
  render(
    <OperationsHomeView
      products={[
        { id: '1', nombre: 'Tornillo', codigo: 'TOR-1', cantidad: 8, stockMinimo: 5 },
        { id: '2', nombre: 'Tuerca', codigo: 'TUE-1', cantidad: 0, stockMinimo: 4 },
        { id: '3', nombre: 'Arandela', codigo: 'ARA-1', cantidad: 2, stockMinimo: 5 },
        { id: '4', nombre: 'Archivado', codigo: 'ARC-1', cantidad: 20, stockMinimo: 5, archivado: true },
      ]}
      boxes={[]}
      alerts={[]}
      onNavigate={vi.fn()}
      onNavigateStockFilter={onNavigateStockFilter}
      onQuickPrepare={onQuickPrepare}
      onQuickReceive={onQuickReceive}
      onQuickWithdraw={onQuickWithdraw}
      onQuickStockEntry={onQuickStockEntry}
      onViewProduct={onViewProduct}
    />
  );
  return { onQuickPrepare, onQuickReceive, onQuickWithdraw, onQuickStockEntry, onNavigateStockFilter, onViewProduct };
};

describe('OperationsHomeView', () => {
  it('muestra las métricas reales y navega al filtro correspondiente', () => {
    const { onNavigateStockFilter } = setup();
    expect(screen.getByRole('button', { name: /productos activos/i })).toHaveTextContent('3');
    expect(screen.getByRole('button', { name: /sin stock/i })).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /stock bajo/i })).toHaveTextContent('1');
    fireEvent.click(screen.getByRole('button', { name: /sin stock/i }));
    expect(onNavigateStockFilter).toHaveBeenCalledWith('critical');
  });

  it('pide confirmar presencia física antes de sumar stock y permite preparar una caja si aún no llegó', () => {
    const { onQuickPrepare, onQuickStockEntry } = setup();
    fireEvent.click(screen.getAllByRole('button', { name: /sumar stock ahora/i })[0]);
    expect(screen.getByRole('dialog')).toHaveTextContent('¿La mercadería ya se encuentra físicamente en el depósito?');
    fireEvent.click(screen.getByRole('button', { name: /no, preparar caja/i }));
    expect(onQuickPrepare).toHaveBeenCalledOnce();
    expect(onQuickStockEntry).not.toHaveBeenCalled();
  });

  it('confirma el ingreso únicamente cuando la mercadería ya está en el depósito', () => {
    const { onQuickPrepare, onQuickStockEntry } = setup();
    fireEvent.click(screen.getAllByRole('button', { name: /sumar stock ahora/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /sí, registrar ingreso/i }));
    expect(onQuickStockEntry).toHaveBeenCalledOnce();
    expect(onQuickPrepare).not.toHaveBeenCalled();
  });

  it('mantiene Preparar caja como una acción independiente de cualquier ingreso', () => {
    const { onQuickPrepare, onQuickStockEntry } = setup();
    fireEvent.click(screen.getByRole('button', { name: /preparar caja/i }));
    expect(onQuickPrepare).toHaveBeenCalledOnce();
    expect(onQuickStockEntry).not.toHaveBeenCalled();
  });

  it('conserva la búsqueda local por código y abre la ficha seleccionada', () => {
    const { onViewProduct } = setup();
    const search = screen.getByRole('searchbox', { name: /consultar stock del depósito/i });
    fireEvent.change(search, { target: { value: 'TUE-1' } });
    fireEvent.click(screen.getByRole('option'));
    expect(onViewProduct).toHaveBeenCalledWith(expect.objectContaining({ codigo: 'TUE-1' }));
  });
});
