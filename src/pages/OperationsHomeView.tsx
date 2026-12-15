import React, { useEffect, useMemo, useState } from 'react';
import {
  Package, Truck, Search, AlertTriangle, ArrowRight, Wifi, WifiOff,
  ArrowUpCircle, ArrowDownCircle, GraduationCap, FlaskConical, X,
  Boxes, CircleAlert, ArrowLeftRight, CheckCircle2, Warehouse,
} from 'lucide-react';
import type { Producto } from '../types/product';
import type { CajaLogistica, TrasladoLogistico } from '../types/logistics';
import type { DepositoConfig, OperationalAlert } from '../types/operations';
import { SearchEngine } from '@/search/searchEngine';
import { formatBrandLabel } from '@/utils/brand';
import { Modal } from '@/components/common/Modal';

const WELCOME_SEEN_KEY = 'afm_welcome_seen_v1';

interface OperationsHomeViewProps {
  products: Producto[];
  boxes: CajaLogistica[];
  transfers?: TrasladoLogistico[];
  alerts: OperationalAlert[];
  config?: DepositoConfig;
  onNavigate: (section: string) => void;
  onNavigateStockFilter?: (filter: 'all' | 'low' | 'critical') => void;
  onQuickPrepare: () => void;
  onQuickReceive: () => void;
  onQuickWithdraw: () => void;
  onQuickStockEntry: () => void;
  onViewProduct: (product: Producto) => void;
  onOpenLearning?: () => void;
  onOpenPractice?: () => void;
}

const greetingForHour = (hour: number) =>
  hour < 12 ? 'Buen día' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';

export const OperationsHomeView: React.FC<OperationsHomeViewProps> = ({
  products, boxes, transfers = [], alerts, config, onNavigate,
  onNavigateStockFilter, onQuickPrepare, onQuickReceive, onQuickWithdraw,
  onQuickStockEntry, onViewProduct, onOpenLearning, onOpenPractice,
}) => {
  const [search, setSearch] = useState('');
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const greeting = greetingForHour(new Date().getHours());
  const [showWelcome, setShowWelcome] = useState(() => {
    try { return !localStorage.getItem(WELCOME_SEEN_KEY); } catch { return false; }
  });
  const [showStockEntryPrompt, setShowStockEntryPrompt] = useState(false);

  const dismissWelcome = () => {
    setShowWelcome(false);
    try { localStorage.setItem(WELCOME_SEEN_KEY, '1'); } catch { /* storage can be unavailable */ }
  };

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const activeProducts = useMemo(
    () => products.filter((p) => !p.archivado && !p.unificadoEnId), [products]
  );
  const noStockCount = useMemo(
    () => activeProducts.filter((p) => (p.cantidad || 0) <= 0).length, [activeProducts]
  );
  const lowStockCount = useMemo(
    () => activeProducts.filter((p) => SearchEngine.getStockStatus(p.cantidad, p.stockMinimo).level === 'low').length,
    [activeProducts]
  );
  const searchResults = useMemo(() => {
    if (!search.trim()) return [];
    return SearchEngine.performLocalSearch(activeProducts, search, { limit: 8 });
  }, [activeProducts, search]);
  const preparedBoxes = useMemo(() => boxes.filter((b) => b.estado === 'preparada'), [boxes]);
  const boxesToReceive = useMemo(() => boxes.filter((b) => b.estado === 'en_traslado'), [boxes]);
  const partialBoxes = useMemo(() => boxes.filter((b) => b.estado === 'recibida_parcial'), [boxes]);
  const activeTransfers = useMemo(
    () => transfers.filter((t) => t.estado === 'en_traslado' || t.estado === 'parcial'), [transfers]
  );
  const urgentAlerts = useMemo(() => alerts.filter((a) => a.severidad === 'alta').slice(0, 3), [alerts]);

  const getSectorName = (sectorId?: string) => {
    if (!sectorId) return null;
    return config?.sectores.find((s) => s.id === sectorId)?.nombre || sectorId;
  };

  const navigateToStock = (filter: 'all' | 'low' | 'critical') => {
    if (onNavigateStockFilter) onNavigateStockFilter(filter);
    else onNavigate('productos');
  };

  return (
    <div className="afm-home space-y-5 sm:space-y-6">
      {showWelcome && <section className="afm-first-run">
        <div><strong>Bienvenido a AFM STOCK</strong><span>Aprendé a ingresar y retirar mercadería en pocos minutos.</span></div>
        <button onClick={() => { dismissWelcome(); onOpenLearning?.(); }}>Aprender ahora</button>
        <button className="dismiss" onClick={dismissWelcome}>Ir al sistema</button>
      </section>}
      <section className="afm-welcome" aria-labelledby="home-welcome-title">
        <div className="afm-welcome-copy">
          <div className="afm-welcome-icon"><span aria-hidden="true">👋</span></div>
          <div>
            <p className="afm-eyebrow">FERRETERÍA CARNEVALE · DEPÓSITO</p>
            <h2 id="home-welcome-title">{greeting}</h2>
            <p>Gestioná el depósito de forma simple y segura.</p>
          </div>
        </div>
        <span className={`afm-online ${isOnline ? '' : 'is-offline'}`} role="status">
          {isOnline ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
          {isOnline ? 'En línea' : 'Sin conexión'}
        </span>
      </section>

      <section className="afm-panel afm-search-panel">
        <label htmlFor="home-quick-search" className="afm-section-title">Consultar stock del depósito</label>
        <div className="afm-search-wrap">
          <Search className="h-5 w-5" aria-hidden="true" />
          <input
            id="home-quick-search" type="search" value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar producto, marca o código..."
            autoComplete="off" />
          {search && <button onClick={() => setSearch('')} aria-label="Limpiar búsqueda"><X className="h-4 w-4" /></button>}
        </div>
        {search.trim() && (
          <div className="afm-search-results" role="listbox" aria-label="Resultados de búsqueda">
            {searchResults.length === 0 ? (
              <p className="p-4 text-sm text-slate-500 text-center">No encontramos productos para «{search}».</p>
            ) : searchResults.map((p) => {
                const sectorName = p.ubicacion?.trim() || getSectorName(p.sector);
              const stockStatus = SearchEngine.getStockStatus(p.cantidad, p.stockMinimo);
              return (
                <button key={p.id} onClick={() => onViewProduct(p)} className="afm-search-result" role="option" aria-selected="false">
                  <span className="min-w-0">
                    <strong>{SearchEngine.highlightReact(p.nombre, search)}</strong>
                    <span className="afm-search-meta">
                      {p.marca?.trim() ? SearchEngine.highlightReact(formatBrandLabel(p.marca), search) : <span className="text-slate-400">Sin marca</span>}
                      {p.codigo && <><span>·</span><span className="font-mono">{p.codigo}</span></>}
                      {sectorName && <><span>·</span><span>{sectorName}</span></>}
                    </span>
                  </span>
                  <span className="text-right shrink-0"><strong className={`text-xl font-black font-mono ${stockStatus.colorClass}`}>{p.cantidad ?? 0}</strong><small>en stock</small></span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="home-operations-title">
        <div className="afm-section-heading"><div><p className="afm-eyebrow">ACCIONES FRECUENTES</p><h2 id="home-operations-title" className="afm-section-title">Operaciones del depósito</h2></div></div>
        <div className="afm-operation-grid">
          <button onClick={onQuickPrepare} className="afm-operation-card prepare">
            <span className="afm-operation-icon"><Package /></span>
            <span className="afm-operation-copy"><strong>Preparar caja</strong><span>Armá lo que vas a enviar al depósito.</span><small>No modifica las existencias.</small></span>
            <ArrowRight className="afm-operation-arrow" />
          </button>
          <button onClick={onQuickReceive} className="afm-operation-card receive">
            <span className="afm-operation-icon"><Truck /></span>
            <span className="afm-operation-copy"><strong>Recibir mercadería</strong><span>Confirmá lo que llegó en una caja.</span><small>Suma al stock al confirmar.</small></span>
            <ArrowRight className="afm-operation-arrow" />
          </button>
          <button onClick={() => setShowStockEntryPrompt(true)} className="afm-operation-card stock-entry">
            <span className="afm-operation-icon"><ArrowDownCircle /></span>
            <span className="afm-operation-copy"><strong>Sumar stock ahora</strong><span>Registrá mercadería que ya está físicamente en el depósito.</span><small>Actualiza el stock inmediatamente.</small></span>
            <ArrowRight className="afm-operation-arrow" />
          </button>
        </div>
      </section>

      <div className="afm-home-overview">
        <section className="afm-panel afm-pending-panel" aria-labelledby="pending-operations-title">
          <div className="afm-panel-heading"><h2 id="pending-operations-title"><Package className="h-5 w-5" /> Operaciones pendientes</h2></div>
          {preparedBoxes.length === 0 && boxesToReceive.length === 0 && partialBoxes.length === 0 && activeTransfers.length === 0 ? (
            <div className="afm-all-clear"><CheckCircle2 /><span>Todo al día. No hay operaciones pendientes.</span></div>
          ) : (
            <div className="afm-pending-list">
              {preparedBoxes.length > 0 && <button onClick={() => onNavigate('logistica')} className="afm-pending-row"><span className="afm-pending-icon violet"><Package /></span><span className="afm-pending-copy"><strong>Cajas preparadas</strong><small>Listas para organizar su traslado.</small></span><b>{preparedBoxes.length}</b><ArrowRight /></button>}
              {boxesToReceive.length > 0 && <button onClick={onQuickReceive} className="afm-pending-row"><span className="afm-pending-icon violet"><Package /></span><span className="afm-pending-copy"><strong>Cajas por recibir</strong><small>Cajas que están en traslado al depósito.</small></span><b>{boxesToReceive.length}</b><ArrowRight /></button>}
              {activeTransfers.length > 0 && <button onClick={() => onNavigate('logistica')} className="afm-pending-row"><span className="afm-pending-icon sky"><ArrowLeftRight /></span><span className="afm-pending-copy"><strong>Traslados en curso</strong><small>Movimientos entre depósitos.</small></span><b>{activeTransfers.length}</b><ArrowRight /></button>}
              {partialBoxes.length > 0 && <button onClick={onQuickReceive} className="afm-pending-row"><span className="afm-pending-icon amber"><Truck /></span><span className="afm-pending-copy"><strong>Recepciones parciales</strong><small>Cajas con artículos por completar.</small></span><b>{partialBoxes.length}</b><ArrowRight /></button>}
            </div>
          )}
        </section>

        <section className="afm-panel afm-inventory-panel" aria-labelledby="inventory-state-title">
          <div className="afm-panel-heading"><h2 id="inventory-state-title"><Boxes className="h-5 w-5" /> Estado del inventario</h2></div>
          <div className="afm-metric-grid">
            <button onClick={() => navigateToStock('all')} className="afm-metric-card active-stock"><CheckCircle2 /><strong>{activeProducts.length}</strong><span>Productos activos</span></button>
            <button onClick={() => navigateToStock('critical')} className="afm-metric-card empty-stock"><CircleAlert /><strong>{noStockCount}</strong><span>Sin stock</span></button>
            <button onClick={() => navigateToStock('low')} className="afm-metric-card low-stock"><AlertTriangle /><strong>{lowStockCount}</strong><span>Stock bajo</span></button>
          </div>
        </section>
      </div>

      <section className="afm-panel afm-other-operations">
        <div className="afm-panel-heading"><h2><Warehouse className="h-5 w-5" /> Otras operaciones</h2></div>
        <button onClick={onQuickWithdraw} className="afm-secondary-action withdrawal"><span><ArrowUpCircle /></span><span><strong>Retirar mercadería</strong><small>Registrá lo que sale físicamente. Reduce el stock al confirmar.</small></span><ArrowRight /></button>
      </section>

      {urgentAlerts.length > 0 && (
        <section className="afm-panel afm-alert-panel">
          <div className="afm-panel-heading"><h2><AlertTriangle className="h-5 w-5" /> Requiere atención</h2><button onClick={() => onNavigate('alerts')}>Ver todas</button></div>
          {urgentAlerts.map((a) => <div key={a.id} className="afm-alert-row"><span>{a.titulo}</span><button onClick={() => onNavigate(a.targetSection)}>Abrir</button></div>)}
        </section>
      )}

      <div className="afm-home-footer">
        <button onClick={() => onOpenLearning ? onOpenLearning() : onNavigate('help')}><GraduationCap /> ¿Necesitás ayuda? Aprendé paso a paso</button>
        {onOpenPractice && <button className="practice" onClick={onOpenPractice}><FlaskConical /> Modo práctica</button>}
      </div>

      <Modal isOpen={showStockEntryPrompt} onClose={() => setShowStockEntryPrompt(false)} title="Antes de sumar stock">
        <p className="text-sm leading-relaxed text-slate-700 mb-5">¿La mercadería ya se encuentra físicamente en el depósito?</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            onClick={() => { setShowStockEntryPrompt(false); onQuickStockEntry(); }}
            className="rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white hover:bg-indigo-700"
          >Sí, registrar ingreso</button>
          <button
            onClick={() => { setShowStockEntryPrompt(false); onQuickPrepare(); }}
            className="rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
          >No, preparar caja</button>
        </div>
      </Modal>
    </div>
  );
};
