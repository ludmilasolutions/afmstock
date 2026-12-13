import { useEffect, useMemo, useState } from 'react';
import { subscribeDepositoConfig } from '../services/sectorsService';
import { subscribePhysicalCounts } from '../services/physicalCountService';
import { computeOperationalAlerts } from '../services/alertsService';
import { DEFAULT_DEPOSITO_CONFIG, type ConteoFisico, type DepositoConfig } from '../types/operations';
import type { Producto } from '../types/product';
import type { Borrador } from '../types/draft';
import type { CajaLogistica } from '../types/logistics';
import { DATA_BACKEND, getSupabaseClient } from '../services/supabase/client';

const DISMISSED_KEY = 'afm_dismissed_alerts_v1';

function loadDismissed(): Record<string, number> {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function useOperations(params: {
  enabled: boolean;
  products: Producto[];
  boxes: CajaLogistica[];
  drafts: Borrador[];
}) {
  const [config, setConfig] = useState<DepositoConfig>(DEFAULT_DEPOSITO_CONFIG);
  const [counts, setCounts] = useState<ConteoFisico[]>([]);
  const [dismissedMap, setDismissedMap] = useState<Record<string, number>>(() => loadDismissed());

  useEffect(() => {
    if (!params.enabled) return;
    if (DATA_BACKEND === 'supabase') {
      const supabase = getSupabaseClient();
      supabase.from('deposito_config').select('*').eq('id', 'deposito').single().then(({ data }) => {
        if (data?.sectores) {
          setConfig({
            sectores: data.sectores,
            diasCajaPendienteAlerta: data.dias_caja_pendiente_alerta ?? 3,
            diasBorradorAntiguoAlerta: data.dias_borrador_antiguo_alerta ?? 5,
            stockBajoDefecto: data.stock_bajo_defecto ?? 5,
          });
        }
      });
      supabase.from('conteos').select('*').order('created_at', { ascending: false }).limit(50).then(({ data }) => {
        if (data) setCounts(data as any);
      });
      return;
    }
    const u1 = subscribeDepositoConfig(setConfig);
    const u2 = subscribePhysicalCounts(setCounts);
    return () => {
      u1();
      u2();
    };
  }, [params.enabled]);

  const allAlerts = useMemo(
    () =>
      computeOperationalAlerts({
        products: params.products,
        boxes: params.boxes,
        drafts: params.drafts,
        counts,
        config,
      }),
    [params.products, params.boxes, params.drafts, counts, config]
  );

  const now = Date.now();
  const activeAlerts = useMemo(
    () => allAlerts.filter((a) => !dismissedMap[a.id] || dismissedMap[a.id] < now),
    [allAlerts, dismissedMap, now]
  );

  const dismissAlert = (alertId: string, hours = 24 * 365) => {
    const until = Date.now() + hours * 60 * 60 * 1000;
    const next = { ...dismissedMap, [alertId]: until };
    setDismissedMap(next);
    try {
      localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const restoreAllAlerts = () => {
    setDismissedMap({});
    try {
      localStorage.removeItem(DISMISSED_KEY);
    } catch {
      // ignore
    }
  };

  return {
    config,
    counts,
    allAlerts,
    activeAlerts,
    dismissAlert,
    restoreAllAlerts,
  };
}
