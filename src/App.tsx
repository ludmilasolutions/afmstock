import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useProductos } from '@/hooks/useProductos';
import { useMovimientos } from '@/hooks/useMovimientos';
import { useBorradores } from '@/hooks/useBorradores';
import { useLogistica } from '@/hooks/useLogistica';
import { useOperations } from '@/hooks/useOperations';
import { useToast } from '@/context/ToastContext';
import { Producto, ProductoInput } from '@/types/product';
import { Movimiento } from '@/types/movement';
import { LoginPage } from '@/components/auth/LoginPage';
import { Header } from '@/components/layout/Header';
import { Sidebar, NavSection } from '@/components/layout/Sidebar';
import { MobileNav } from '@/components/layout/MobileNav';
import { ProductsView } from '@/pages/ProductsView';
import { QuickNotesPanel } from '@/components/notes/QuickNotesPanel';
import { ProductFormModal } from '@/components/products/ProductFormModal';
import { ProductQuickAdjustModal } from '@/components/products/ProductQuickAdjustModal';
import { ProductDetailModal } from '@/components/products/ProductDetailModal';
import { MovementFormModal } from '@/components/movements/MovementFormModal';
import { MultiDirectIncomeModal } from '@/components/movements/MultiDirectIncomeModal';
import { RevertChoiceModal } from '@/components/movements/RevertChoiceModal';
import { BoxFormModal } from '@/components/logistics/BoxFormModal';
import { MultiWithdrawalModal } from '@/components/logistics/MultiWithdrawalModal';
import type { CajaLogistica } from '@/types/logistics';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { Spinner } from '@/components/common/Spinner';
import { InteractiveTourOverlay } from '@/components/learning/InteractiveTourOverlay';
import { confirmSupabaseMultiDirectIncome } from '@/services/supabase/inventorySupabaseService';
import {
  INTERACTIVE_TUTORIALS,
  getCompletedTutorials,
  hasSeenAutoGuide,
  markAutoGuideSeen,
  markTutorialCompleted,
  type InteractiveTutorial,
} from '@/data/tutorialsData';
import { WifiOff } from 'lucide-react';

// Code splitting por módulo (Fase D — Optimización de bundle)
const OperationsHomeView = lazy(() =>
  import('@/pages/OperationsHomeView').then((m) => ({ default: m.OperationsHomeView }))
);
const MoreMenuView = lazy(() =>
  import('@/pages/MoreMenuView').then((m) => ({ default: m.MoreMenuView }))
);
const MovementsView = lazy(() =>
  import('@/pages/MovementsView').then((m) => ({ default: m.MovementsView }))
);
const LogisticsView = lazy(() =>
  import('@/pages/LogisticsView').then((m) => ({ default: m.LogisticsView }))
);
const DuplicatesView = lazy(() =>
  import('@/pages/DuplicatesView').then((m) => ({ default: m.DuplicatesView }))
);
const HelpGuideView = lazy(() =>
  import('@/pages/HelpGuideView').then((m) => ({ default: m.HelpGuideView }))
);
const SectorsView = lazy(() =>
  import('@/pages/SectorsView').then((m) => ({ default: m.SectorsView }))
);
const AlertsView = lazy(() =>
  import('@/pages/AlertsView').then((m) => ({ default: m.AlertsView }))
);
const PhysicalCountView = lazy(() =>
  import('@/pages/PhysicalCountView').then((m) => ({ default: m.PhysicalCountView }))
);
const QualityCenterView = lazy(() =>
  import('@/pages/QualityCenterView').then((m) => ({ default: m.QualityCenterView }))
);
const StatisticsView = lazy(() =>
  import('@/pages/StatisticsView').then((m) => ({ default: m.StatisticsView }))
);
const ThermalReceiptModal = lazy(() =>
  import('@/components/logistics/ThermalReceiptModal').then((m) => ({ default: m.ThermalReceiptModal }))
);
const PracticeSandboxModal = lazy(() =>
  import('@/components/learning/PracticeSandboxModal').then((m) => ({ default: m.PracticeSandboxModal }))
);
const ProductHistoryModal = lazy(() =>
  import('@/components/products/ProductHistoryModal').then((m) => ({ default: m.ProductHistoryModal }))
);

export const App: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const {
    products,
    loading: prodLoading,
    addProduct,
    editProduct,
    adjustStock,
    archiveProduct,
    restoreProduct,
    mergeProducts,
  } = useProductos();

  const {
    movements,
    loading: movLoading,
    hasMore: hasMoreMovements,
    loadingMore: loadingMoreMovements,
    loadMoreMovements,
    refreshMovements,
    addMovement,
    revertMovement,
  } = useMovimientos();

  const {
    drafts,
    loading: draftLoading,
    createDraft,
    removeDraft,
    processDraft,
  } = useBorradores();

  const {
    boxes,
    refreshSupabaseLogistics,
    transfers,
    withdrawals,
    createBox,
    updateBoxItems,
    transitionBoxStatus,
    recordBoxPrintRequest,
    createTransfer,
    receiveBoxItems,
    confirmMultiWithdrawal,
  } = useLogistica();

  const {
    config: depositoConfig,
    counts: physicalCounts,
    activeAlerts,
    dismissAlert,
    restoreAllAlerts,
  } = useOperations({
    enabled: Boolean(user),
    products,
    boxes,
    drafts,
  });

  const navigateFriendly = (section: string) => {
    const map: Record<string, NavSection> = {
      dashboard: 'inicio',
      products: 'productos',
      sectors: 'sectores',
      duplicates: 'duplicados',
      quality: 'calidad',
      logistics: 'logistica',
      movements: 'movimientos',
      counts: 'conteos',
      alerts: 'alertas',
      stats: 'estadisticas',
      drafts: 'notas',
      help: 'ayuda',
    };
    setActiveSection(map[section] || (section as NavSection));
  };

  const [activeSection, setActiveSection] = useState<NavSection>('inicio');
  const [qrBoxCode, setQrBoxCode] = useState<string | null>(null);
  const [quickPrepareOpen, setQuickPrepareOpen] = useState(false);
  const [quickWithdrawOpen, setQuickWithdrawOpen] = useState(false);
  const [quickDirectIncomeOpen, setQuickDirectIncomeOpen] = useState(false);
  const [createdBoxToPrint, setCreatedBoxToPrint] = useState<CajaLogistica | null>(null);
  const [activeTutorial, setActiveTutorial] = useState<InteractiveTutorial | null>(null);
  const [practiceOpen, setPracticeOpen] = useState(false);
  const [completedTutorials, setCompletedTutorials] = useState<string[]>(() => getCompletedTutorials());

  // Detectar ruta directa desde QR (?caja=C-000001) protegida por autenticación
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cajaParam = params.get('caja');
    if (cajaParam) {
      setQrBoxCode(cajaParam.trim().toUpperCase());
      setActiveSection('logistica');
    }
  }, []);

  // Estado de modales
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [productToEdit, setProductToEdit] = useState<Producto | null>(null);

  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [productToAdjust, setProductToAdjust] = useState<Producto | null>(null);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [productForDetail, setProductForDetail] = useState<Producto | null>(null);

  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [productForHistory, setProductForHistory] = useState<Producto | null>(null);

  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [physicalEntryConfirmed, setPhysicalEntryConfirmed] = useState(false);
  const [movementDefaultType, setMovementDefaultType] = useState<'entrada' | 'salida'>('entrada');
  const [movementPreselectedProduct, setMovementPreselectedProduct] = useState<Producto | null>(null);

  // Modales de confirmación
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [productToArchive, setProductToArchive] = useState<Producto | null>(null);
  const [archiveLoading, setArchiveLoading] = useState(false);

  const [movementToRevert, setMovementToRevert] = useState<Movimiento | null>(null);

  // Filtro de bajo stock activado desde Dashboard
  const [filterStockLevel, setFilterStockLevel] = useState<'all' | 'availableLow' | 'critical'>('all');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeSection]);

  // Estado de conectividad
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const activeProducts = useMemo(() => products.filter((p) => !p.archivado), [products]);
  const pendingDraftsCount = useMemo(() => drafts.filter((d) => !d.procesado).length, [drafts]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
        <Spinner size="lg" text="Iniciando AFM STOCK…" />
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const lowStockCount = activeProducts.filter((p) => (p.cantidad || 0) < (p.stockMinimo || 5)).length;

  const handleOpenNewProduct = () => {
    setProductToEdit(null);
    setProductModalOpen(true);
  };

  const handleOpenEditProduct = (p: Producto) => {
    setProductToEdit(p);
    setProductModalOpen(true);
  };

  const handleOpenAdjust = (p: Producto) => {
    setProductToAdjust(p);
    setAdjustModalOpen(true);
  };

  const handleOpenDetail = (p: Producto) => {
    setProductForDetail(p);
    setDetailModalOpen(true);
  };

  const handleOpenHistory = (p: Producto) => {
    setProductForHistory(p);
    setHistoryModalOpen(true);
  };

  const handleOpenNewMovement = (type: 'entrada' | 'salida' = 'entrada', prod: Producto | null = null, confirmed = false) => {
    setPhysicalEntryConfirmed(confirmed);
    setMovementDefaultType(type);
    setMovementPreselectedProduct(prod);
    setMovementModalOpen(true);
  };

  const handlePromptArchiveProduct = (p: Producto) => {
    setProductToArchive(p);
    setConfirmArchiveOpen(true);
  };

  const handleExecuteArchiveProduct = async () => {
    if (!productToArchive) return;
    try {
      setArchiveLoading(true);
      await archiveProduct(productToArchive.id);
      showToast(`Producto "${productToArchive.nombre}" archivado (historial conservado)`, 'success');
      setConfirmArchiveOpen(false);
      setProductToArchive(null);
    } catch (err: any) {
      showToast(err.message || 'No se pudo archivar el producto', 'error');
    } finally {
      setArchiveLoading(false);
    }
  };

  const handleRestoreProduct = async (p: Producto) => {
    try {
      await restoreProduct(p.id);
      showToast(`Producto "${p.nombre}" restaurado al inventario activo`, 'success');
    } catch (err: any) {
      showToast(err.message || 'No se pudo restaurar el producto', 'error');
    }
  };

  const handleSaveProduct = async (data: ProductoInput) => {
    if (productToEdit) {
      await editProduct(productToEdit.id, data);
      showToast('Producto actualizado correctamente', 'success');
    } else {
      await addProduct(data);
      refreshMovements().catch(() => {});
      showToast('Producto creado con éxito', 'success');
    }
  };

  const pendingBoxesCount = boxes.filter(
    (b) => b.estado === 'en_traslado' || b.estado === 'recibida_parcial'
  ).length;

  const triggerAutoGuide = (tutorialId: string) => {
    if (hasSeenAutoGuide(tutorialId)) return;
    const found = INTERACTIVE_TUTORIALS.find((t) => t.id === tutorialId);
    if (found) {
      markAutoGuideSeen(tutorialId);
      setActiveTutorial(found);
    }
  };

  const handleQuickPrepare = () => {
    setQuickWithdrawOpen(false);
    setQuickPrepareOpen(true);
    triggerAutoGuide('preparar-caja');
  };

  const handleQuickReceive = () => {
    setQuickPrepareOpen(false);
    setQuickWithdrawOpen(false);
    setActiveSection('logistica');
    triggerAutoGuide('recibir-mercaderia');
  };

  const handleQuickWithdraw = () => {
    setQuickPrepareOpen(false);
    setQuickWithdrawOpen(true);
  };

  const handleQuickStockEntry = () => {
    setQuickPrepareOpen(false);
    setQuickWithdrawOpen(false);
    setQuickDirectIncomeOpen(true);
  };

  const sectionTitles: Record<NavSection, string> = {
    inicio: 'AFM STOCK · Depósito',
    mas: 'Más herramientas',
    productos: 'Existencias e Inventario',
    sectores: 'Sectores del Depósito',
    duplicados: 'Unir Productos Duplicados',
    calidad: 'Revisar Problemas del Inventario',
    logistica: 'Logística de Cajas y Retiros',
    movimientos: 'Historial de Movimientos',
    conteos: 'Conteo Físico y Diferencias',
    alertas: 'Alertas Operativas',
    estadisticas: 'Estadísticas y Reportes',
    notas: 'Recordatorios y Notas Rápidas',
    ayuda: 'Ayuda y Guía de Uso',
  };

  const isLoadingData = prodLoading || movLoading || draftLoading;

  return (
    <div className="min-h-screen bg-[#f3f4fb] flex flex-col md:flex-row antialiased selection:bg-indigo-600 selection:text-white">
      {/* Sidebar Desktop */}
      <Sidebar
        activeSection={activeSection}
        onNavigate={(s) => {
          setQuickPrepareOpen(false);
          setQuickWithdrawOpen(false);
          setActiveSection(s);
          if (s === 'productos') setFilterStockLevel('all');
        }}
        onQuickPrepare={handleQuickPrepare}
        onOpenPractice={() => setPracticeOpen(true)}
        activeQuickAction={quickPrepareOpen ? 'prepare' : quickWithdrawOpen ? 'withdraw' : activeSection === 'logistica' ? 'receive' : null}
        onQuickReceive={handleQuickReceive}
        onQuickWithdraw={handleQuickWithdraw}
        pendingBoxesCount={pendingBoxesCount}
        lowStockCount={lowStockCount}
        draftsCount={pendingDraftsCount}
        alertsCount={activeAlerts.length}
      />

      {/* Main Container */}
      <div className="afm-app-content flex-1 flex flex-col min-w-0 pb-20 md:pb-8">
        <Header title={sectionTitles[activeSection]} onOpenHelp={() => setActiveSection('ayuda')} />

        {!isOnline && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 md:px-8 py-2.5 flex items-center gap-2 text-xs font-semibold text-amber-900">
            <WifiOff className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span>Sin conexión a internet. Podés consultar la Guía de Uso; evitá registrar movimientos hasta recuperar señal.</span>
          </div>
        )}

        <main className="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto" data-section={activeSection}>
          {isLoadingData ? (
            <div className="py-24 flex items-center justify-center">
              <Spinner text="Cargando inventario..." />
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="py-20 flex items-center justify-center">
                  <Spinner text="Cargando módulo..." />
                </div>
              }
            >
              {activeSection === 'inicio' && (
                <OperationsHomeView
                  products={products}
                  boxes={boxes}
                  transfers={transfers}
                  alerts={activeAlerts}
                  config={depositoConfig}
                  onNavigate={navigateFriendly}
                  onNavigateStockFilter={(filter) => {
                    setFilterStockLevel(filter === 'low' ? 'availableLow' : filter);
                    setActiveSection('productos');
                  }}
                  onQuickPrepare={handleQuickPrepare}
                  onQuickReceive={handleQuickReceive}
                  onQuickWithdraw={handleQuickWithdraw}
                  onQuickStockEntry={handleQuickStockEntry}
                  onViewProduct={handleOpenDetail}
                  onOpenLearning={() => setActiveSection('ayuda')}
                  onOpenPractice={() => setPracticeOpen(true)}
                />
              )}

              {activeSection === 'mas' && (
                <MoreMenuView
                  onNavigate={(s) => {
                    setActiveSection(s);
                    if (s === 'productos') setFilterStockLevel('all');
                  }}
                  onOpenPractice={() => setPracticeOpen(true)}
                  lowStockCount={lowStockCount}
                  alertsCount={activeAlerts.length}
                  draftsCount={pendingDraftsCount}
                />
              )}

              {activeSection === 'productos' && (
                <ProductsView
                  products={products}
                  initialStockFilter={filterStockLevel}
                  onAddProduct={handleOpenNewProduct}
                  onEditProduct={handleOpenEditProduct}
                  onAdjustProduct={handleOpenAdjust}
                  onDeleteProduct={handlePromptArchiveProduct}
                  onRestoreProduct={handleRestoreProduct}
                  onViewHistory={handleOpenHistory}
                  onViewDetail={handleOpenDetail}
                />
              )}

              {activeSection === 'logistica' && (
                <LogisticsView
                  products={activeProducts}
                  boxes={boxes}
                  transfers={transfers}
                  withdrawals={withdrawals}
                  initialBoxCode={qrBoxCode}
                  onClearInitialBoxCode={() => setQrBoxCode(null)}
                  onCreateBox={createBox}
                  onUpdateBox={updateBoxItems}
                  onTransitionBox={transitionBoxStatus}
                  onPrintRequest={recordBoxPrintRequest}
                  onCreateTransfer={createTransfer}
                  onReceiveBox={async (params) => {
                    const res = await receiveBoxItems(params);
                    refreshMovements().catch(() => {});
                    return res;
                  }}
                  onConfirmWithdrawal={async (params) => {
                    const res = await confirmMultiWithdrawal(params);
                    refreshMovements().catch(() => {});
                    return res;
                  }}
                />
              )}

              {activeSection === 'movimientos' && (
                <div className="space-y-4">
                  <MovementsView
                    movements={movements}
                    onOpenNewMovement={() => handleOpenNewMovement('entrada')}
                    onRevertMovement={setMovementToRevert}
                  />
                  {hasMoreMovements && (
                    <div className="flex justify-center pt-2">
                      <button
                        onClick={loadMoreMovements}
                        disabled={loadingMoreMovements}
                        className="px-5 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-xs disabled:opacity-50 cursor-pointer"
                      >
                        {loadingMoreMovements ? 'Cargando historial...' : 'Cargar movimientos anteriores (250 más)'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeSection === 'notas' && (
                <QuickNotesPanel
                  drafts={drafts}
                  products={activeProducts}
                  onAddDraft={async (t) => {
                    await createDraft(t);
                  }}
                  onDeleteDraft={removeDraft}
                  onProcessDraft={async (params) => {
                    const res = await processDraft(params);
                    refreshMovements().catch(() => {});
                    return res;
                  }}
                />
              )}

              {activeSection === 'duplicados' && (
                <DuplicatesView
                  products={products}
                  movements={movements}
                  onMergeProducts={async (params) => {
                    await mergeProducts(params);
                    refreshMovements().catch(() => {});
                  }}
                />
              )}

              {activeSection === 'sectores' && (
                <SectorsView products={products} config={depositoConfig} />
              )}

              {activeSection === 'calidad' && (
                <QualityCenterView
                  products={products}
                  movements={movements}
                  history={[]}
                  onNavigate={navigateFriendly}
                />
              )}

              {activeSection === 'conteos' && (
                <PhysicalCountView
                  products={products}
                  movements={movements}
                  counts={physicalCounts}
                  config={depositoConfig}
                  onMovementCreated={() => {
                    refreshMovements().catch(() => {});
                  }}
                />
              )}

              {activeSection === 'alertas' && (
                <AlertsView
                  alerts={activeAlerts}
                  onNavigate={navigateFriendly}
                  onDismiss={dismissAlert}
                  onRestoreAll={restoreAllAlerts}
                />
              )}

              {activeSection === 'estadisticas' && (
                <StatisticsView
                  products={products}
                  movements={movements}
                  boxes={boxes}
                  withdrawals={withdrawals}
                  counts={physicalCounts}
                  config={depositoConfig}
                />
              )}

              {activeSection === 'ayuda' && (
                <HelpGuideView
                  onStartTutorial={(tut) => setActiveTutorial(tut)}
                  onOpenPractice={() => setPracticeOpen(true)}
                  completedTutorials={completedTutorials}
                />
              )}
            </Suspense>
          )}
        </main>
      </div>

      {/* Navegación inferior móvil */}
      <MobileNav
        activeSection={activeSection}
        activeQuickAction={quickPrepareOpen ? 'prepare' : quickWithdrawOpen ? 'withdraw' : activeSection === 'logistica' ? 'receive' : null}
        onNavigate={(s) => {
          setQuickPrepareOpen(false);
          setQuickWithdrawOpen(false);
          setActiveSection(s);
          if (s === 'productos') setFilterStockLevel('all');
        }}
        onQuickPrepare={handleQuickPrepare}
        onQuickReceive={handleQuickReceive}
        onQuickWithdraw={handleQuickWithdraw}
        pendingBoxesCount={pendingBoxesCount}
        lowStockCount={lowStockCount}
        draftsCount={pendingDraftsCount}
        alertsCount={activeAlerts.length}
      />

      {/* Modales de Producto */}
      <ProductFormModal
        isOpen={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        productToEdit={productToEdit}
        existingProducts={activeProducts}
        onOpenExisting={handleOpenDetail}
        onQuickEntry={(p) => handleOpenNewMovement('entrada', p)}
        onSave={handleSaveProduct}
      />

      <ProductQuickAdjustModal
        isOpen={adjustModalOpen}
        onClose={() => setAdjustModalOpen(false)}
        product={productToAdjust}
        onAdjust={async (productId, newStock, motivo) => {
          await adjustStock(productId, newStock, motivo);
          refreshMovements().catch(() => {});
        }}
      />

      <ProductDetailModal
        isOpen={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        product={productForDetail}
        onAdjust={handleOpenAdjust}
        onEdit={handleOpenEditProduct}
      />

      {historyModalOpen && (
        <Suspense fallback={null}>
          <ProductHistoryModal
            isOpen={historyModalOpen}
            onClose={() => setHistoryModalOpen(false)}
            product={productForHistory}
            cachedMovements={movements}
          />
        </Suspense>
      )}

      <MovementFormModal
        isOpen={movementModalOpen}
        physicalEntryConfirmed={physicalEntryConfirmed}
        onPrepareBox={() => {
          setMovementModalOpen(false);
          handleQuickPrepare();
        }}
        onClose={() => setMovementModalOpen(false)}
        products={activeProducts}
        defaultType={movementDefaultType}
        preselectedProduct={movementPreselectedProduct}
        onSubmit={async (data) => {
          await addMovement(data);
        }}
      />

      {/* Confirmación Archivar Producto */}
      <ConfirmModal
        isOpen={confirmArchiveOpen}
        title="¿Archivar producto?"
        message={`"${productToArchive?.nombre}" se ocultará del inventario habitual, conservando todo su historial y movimientos. Solo se pueden archivar productos con stock en 0. Podrás restaurarlo cuando quieras.`}
        confirmLabel="Archivar Producto"
        variant="warning"
        loading={archiveLoading}
        onConfirm={handleExecuteArchiveProduct}
        onCancel={() => setConfirmArchiveOpen(false)}
      />
      {movementToRevert && (
        <RevertChoiceModal
          key={movementToRevert.id}
          movement={movementToRevert}
          onSubmit={async (operationId, action) => {
            await revertMovement(movementToRevert, undefined, operationId, action);
            showToast(action === 'cancel' ? 'Movimiento revertido y caja cancelada'
              : action ? 'Movimiento revertido. La caja quedó pendiente.' : 'Movimiento revertido correctamente', 'success');
            if (action) {
              refreshSupabaseLogistics().catch(() => showToast('Actualizá la pantalla para ver la caja.', 'error'));
            }
          }}
          onClose={() => setMovementToRevert(null)}
        />
      )}
      {/* Asistente interactivo de tutoriales */}
      <InteractiveTourOverlay
        tutorial={activeTutorial}
        onNavigate={navigateFriendly}
        onComplete={(id) => {
          setCompletedTutorials(markTutorialCompleted(id));
          showToast('¡Tutorial completado! Podés repetirlo cuando quieras.', 'success');
        }}
        onClose={() => setActiveTutorial(null)}
      />

      {/* Preparar Caja y Retiro Múltiple disponibles sin cambiar de pantalla */}
      <BoxFormModal
        isOpen={quickPrepareOpen}
        onClose={() => setQuickPrepareOpen(false)}
        products={activeProducts}
        boxToEdit={null}
        onCreateBox={createBox}
        onUpdateBox={updateBoxItems}
        onPrintCreatedBox={(box) => setCreatedBoxToPrint(box)}
        onViewBoxes={() => setActiveSection('logistica')}
      />

      {createdBoxToPrint && (
        <Suspense fallback={null}>
          <ThermalReceiptModal
            isOpen={Boolean(createdBoxToPrint)}
            onClose={() => setCreatedBoxToPrint(null)}
            box={createdBoxToPrint}
            onPrintRequested={recordBoxPrintRequest}
          />
        </Suspense>
      )}

      <MultiDirectIncomeModal
        isOpen={quickDirectIncomeOpen}
        onClose={() => setQuickDirectIncomeOpen(false)}
        products={activeProducts}
        onConfirmIncome={async (params) => {
          const res = await confirmSupabaseMultiDirectIncome({
            ...params,
            usuario: user?.email || 'ferreteriacarnevale@gmail.com',
          });
          refreshMovements().catch(() => {});
          return res;
        }}
        onViewMovements={() => setActiveSection('movimientos')}
      />

      <MultiWithdrawalModal
        isOpen={quickWithdrawOpen}
        onClose={() => setQuickWithdrawOpen(false)}
        products={activeProducts}
        onConfirmWithdrawal={async (params) => {
          const res = await confirmMultiWithdrawal(params);
          refreshMovements().catch(() => {});
          return res;
        }}
        onViewMovements={() => setActiveSection('movimientos')}
      />

      {/* Modo Práctica Seguro 100% aislado */}
      {practiceOpen && (
        <Suspense fallback={null}>
          <PracticeSandboxModal isOpen={practiceOpen} onClose={() => setPracticeOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};
