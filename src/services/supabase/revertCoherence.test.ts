import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('P1 Regresión — Coherencia logística en rpc_revert_movement', () => {
  it('la migración 07 recalcula cantidadRecibida, estado de la caja y registra historial_eventos atómicamente', () => {
    const sqlPath = path.resolve(
      __dirname,
      '../../../supabase/migrations/20261213060000_afm_stock_v4_revert_box_coherence.sql'
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).toContain("substring(coalesce(v_orig.nota, '') from 'Recepción caja (C-[0-9]+)')");
    expect(sql).toContain('greatest(0, v_rec - v_orig.cantidad)');
    expect(sql).toContain("'recibida_completa'");
    expect(sql).toContain("'recibida_parcial'");
    expect(sql).toContain("'preparada'");
    expect(sql).toContain('historial_eventos');
  });
});
