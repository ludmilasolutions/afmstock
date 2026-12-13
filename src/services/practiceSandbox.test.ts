import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  createInitialPracticeState,
  practiceEntry,
  practiceExit,
  practicePrepareBox,
  practiceReceiveBox,
  practiceRevertMovement,
} from './practiceSandbox';
import { INTERACTIVE_TUTORIALS } from '@/data/tutorialsData';

describe('Modo Práctica Seguro — Aislamiento y Simulación', () => {
  it('NO importa Firebase ni Firestore en practiceSandbox.ts (aislamiento arquitectónico verificable)', () => {
    const src = fs.readFileSync(path.resolve(__dirname, 'practiceSandbox.ts'), 'utf8');
    expect(src).not.toMatch(/firebase\/firestore/i);
    expect(src).not.toMatch(/services\/firebase/i);
  });

  it('preparar una caja en práctica NO modifica el stock; recién recibirla lo incrementa', () => {
    let state = createInitialPracticeState();
    const initialQty = state.products[0].cantidad;

    state = practicePrepareBox(state, state.products[0].id, 6);
    expect(state.products[0].cantidad).toBe(initialQty);
    expect(state.boxes[0].codigo).toBe('PRAC-C001');
    expect(state.boxes[0].estado).toBe('preparada');

    state = practiceReceiveBox(state, 'PRAC-C001');
    expect(state.products[0].cantidad).toBe(initialQty + 6);
    expect(state.boxes[0].estado).toBe('recibida_completa');
  });

  it('soporta entradas, salidas, bloqueo de stock negativo y reversiones conservando historial', () => {
    let state = createInitialPracticeState();
    const id = state.products[0].id;
    const initial = state.products[0].cantidad;

    state = practiceEntry(state, id, 4);
    expect(state.products[0].cantidad).toBe(initial + 4);

    state = practiceExit(state, id, 2);
    expect(state.products[0].cantidad).toBe(initial + 2);

    expect(() => practiceExit(state, id, 999)).toThrow(/Stock insuficiente/i);

    const lastMovId = state.movements[0].id;
    state = practiceRevertMovement(state, lastMovId);
    expect(state.products[0].cantidad).toBe(initial + 4);
    expect(state.movements.find((m) => m.id === lastMovId)?.revertido).toBe(true);
  });

  it('incluye los 10 tutoriales interactivos requeridos', () => {
    expect(INTERACTIVE_TUTORIALS).toHaveLength(10);
  });
});
