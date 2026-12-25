import { MobileShell } from './components/layout/MobileShell';
import { PrintReportView } from './components/layout/PrintReportView';
import { AppUpdateSheet } from './components/sheets/AppUpdateSheet';
import { DashboardEditorSheet } from './components/sheets/DashboardEditorSheet';
import { PendingReviewSheet } from './components/sheets/PendingReviewSheet';
import { PinLockOverlay } from './components/sheets/PinLockOverlay';
import { QuickAddSheet } from './components/sheets/QuickAddSheet';
import { QuickPresetsSheet } from './components/sheets/QuickPresetsSheet';
import { QuickSetupSheet } from './components/sheets/QuickSetupSheet';
import { ReceiptScanSheet } from './components/sheets/ReceiptScanSheet';
import { TaksaMark } from './components/ui/TaksaMark';
import { AppUpdaterProvider } from './hooks/useAppUpdater';
import { TaksaProvider, useTaksa } from './hooks/useTaksaStore';
import { BudgetPage } from './pages/BudgetPage';
import { DebtsPage } from './pages/DebtsPage';
import { GoalsPage } from './pages/GoalsPage';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { MorePage } from './pages/MorePage';
import { PlansPage } from './pages/PlansPage';
import { RecurringPage } from './pages/RecurringPage';
import { SettingsPage } from './pages/SettingsPage';
import { WalletsPage } from './pages/WalletsPage';

function TaksaContent() {
  const { loading, error, activeTab, refreshAll } = useTaksa();

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Memuat buku kas lokal"
        className="min-h-[100dvh] bg-bg text-ink px-5 pt-4 pb-10"
      >
        <div className="max-w-[460px] mx-auto flex flex-col gap-6">
          <div className="taksa-skeleton h-[268px] rounded-[30px] p-5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-full bg-white/8 flex items-center justify-center">
                  <TaksaMark size={20} monochrome className="text-muted" />
                </span>
                <div className="flex flex-col gap-2">
                  <span className="w-28 h-3.5 rounded-full bg-white/10" />
                  <span className="w-20 h-2.5 rounded-full bg-white/6" />
                </div>
              </div>
              <div className="flex gap-2">
                <span className="w-10 h-10 rounded-full bg-white/8" />
                <span className="w-10 h-10 rounded-full bg-white/8" />
              </div>
            </div>
            <div className="flex flex-col items-center gap-2.5">
              <span className="w-24 h-3 rounded-full bg-white/8" />
              <span className="w-48 h-9 rounded-2xl bg-white/12" />
            </div>
            <div className="grid grid-cols-4 gap-2.5">
              <span className="h-[68px] rounded-[18px] bg-white/8" />
              <span className="h-[68px] rounded-[18px] bg-white/8" />
              <span className="h-[68px] rounded-[18px] bg-white/8" />
              <span className="h-[68px] rounded-[18px] bg-white/8" />
            </div>
          </div>

          <div className="flex items-center gap-3.5 overflow-hidden">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex flex-col items-center gap-2">
                <span className="taksa-skeleton w-[54px] h-[54px] rounded-full" />
                <span className="taksa-skeleton w-12 h-2.5 rounded-full" />
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2.5">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="taksa-skeleton h-[70px] rounded-[20px]" />
            ))}
          </div>

          <p className="text-center text-xs text-muted">Memuat buku kas lokal...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-[100dvh] bg-bg text-ink flex flex-col items-center justify-center gap-4 p-6 text-center">
        <TaksaMark size={36} />
        <h1 className="text-lg font-bold">Gagal membuka penyimpanan lokal</h1>
        <p className="text-sm text-muted max-w-[320px]">{error}</p>
        <button
          type="button"
          onClick={() => void refreshAll()}
          className="min-h-[46px] px-5 rounded-full bg-[#8538FD] text-white text-sm font-semibold"
        >
          Muat Ulang Data
        </button>
      </div>
    );
  }

  return (
    <>
      <MobileShell>
        <div key={activeTab} className="taksa-page-enter">
          {activeTab === 'home' ? <HomePage /> : null}
          {activeTab === 'history' ? <HistoryPage /> : null}
          {activeTab === 'budget' ? <BudgetPage /> : null}
          {activeTab === 'plans' ? <PlansPage /> : null}
          {activeTab === 'wallets' ? <WalletsPage /> : null}
          {activeTab === 'recurring' ? <RecurringPage /> : null}
          {activeTab === 'goals' ? <GoalsPage /> : null}
          {activeTab === 'debts' ? <DebtsPage /> : null}
          {activeTab === 'more' ? <MorePage /> : null}
          {activeTab === 'settings' ? <SettingsPage /> : null}
        </div>
      </MobileShell>
      <QuickAddSheet />
      <QuickPresetsSheet />
      <DashboardEditorSheet />
      <PendingReviewSheet />
      <ReceiptScanSheet />
      <QuickSetupSheet />
      <AppUpdateSheet />
      <PinLockOverlay />
      <PrintReportView />
    </>
  );
}

export function App() {
  return (
    <TaksaProvider>
      <AppUpdaterProvider>
        <TaksaContent />
      </AppUpdaterProvider>
    </TaksaProvider>
  );
}

export default App;
