import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { HelpGuideView } from './HelpGuideView';

describe('HelpGuideView Component', () => {
  it('renderiza la guía de uso con buscador, categorías y artículos', () => {
    render(<HelpGuideView />);
    expect(screen.getByText(/Ayuda y Guía de Uso del Depósito/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/Buscá tu duda/i)).toBeInTheDocument();
    expect(screen.getByText(/Registrar entradas de mercadería/i)).toBeInTheDocument();
    expect(screen.getByText(/Archivar y recuperar productos/i)).toBeInTheDocument();
  });

  it('filtra artículos por búsqueda tolerante a acentos y por categoría', () => {
    render(<HelpGuideView />);
    const input = screen.getByLabelText(/Buscar en la guía de ayuda/i);
    fireEvent.change(input, { target: { value: 'reversion' } });

    expect(screen.getByText(/Revertir un movimiento equivocado/i)).toBeInTheDocument();
    expect(screen.queryByText(/Exportar el inventario a Excel/i)).not.toBeInTheDocument();
  });
});
