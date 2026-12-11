import {
  ArrowsLeftRight,
  House,
  Plus,
  Pulse,
  SquaresFour,
} from '@phosphor-icons/react';
import { useTaksa, type ActiveTab } from '../../hooks/useTaksaStore';

const MORE_SUB_TABS: ActiveTab[] = ['more', 'wallets', 'recurring', 'goals', 'debts', 'settings'];

export function FloatingBottomDock() {
  const { activeTab, setActiveTab, openQuickAdd } = useTaksa();

  const isMoreActive = MORE_SUB_TABS.includes(activeTab);

  const navBtn = (tab: ActiveTab, label: string, active: boolean, icon: React.ReactNode) => (
    <button
      type="button"
      onClick={() => setActiveTab(tab)}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`w-12 h-12 rounded-full flex items-center justify-center transition-[transform,background-color,color,box-shadow] duration-200 ease-[var(--ease-taksa)] active:scale-95 ${
        active
          ? 'bg-ink text-bg shadow-[0_4px_12px_rgba(255,255,255,0.16)]'
          : 'bg-[var(--taksa-dock-well)] text-muted hover:text-ink'
      }`}
    >
      {icon}
    </button>
  );

  return (
    <div className="no-print lg:hidden fixed inset-x-0 bottom-0 z-30 pointer-events-none">
      {/* Smooth bottom fade scrim so scrolling cards never clash behind the dock */}
      <div
        aria-hidden="true"
        className="h-28 w-full bg-gradient-to-t from-bg via-bg/85 to-transparent"
      />
      <nav
        aria-label="Navigasi utama"
        className="absolute inset-x-0 bottom-[max(0.85rem,env(safe-area-inset-bottom))] flex justify-center px-5"
      >
        <div className="taksa-dock pointer-events-auto flex items-center gap-2 p-2">
          {navBtn(
            'home',
            'Beranda',
            activeTab === 'home',
            <House size={21} weight={activeTab === 'home' ? 'fill' : 'regular'} aria-hidden="true" />,
          )}
          {navBtn(
            'history',
            'Riwayat',
            activeTab === 'history',
            <ArrowsLeftRight size={20} weight={activeTab === 'history' ? 'bold' : 'regular'} aria-hidden="true" />,
          )}
          <button
            type="button"
            onClick={() => openQuickAdd('expense')}
            aria-label="Catat transaksi baru"
            className="taksa-orb-btn w-12 h-12 rounded-full text-white flex items-center justify-center active:scale-95 transition-transform"
          >
            <Plus size={22} weight="bold" aria-hidden="true" />
          </button>
          {navBtn(
            'budget',
            'Anggaran',
            activeTab === 'budget',
            <Pulse size={21} weight={activeTab === 'budget' ? 'bold' : 'regular'} aria-hidden="true" />,
          )}
          {navBtn(
            'more',
            'Lainnya',
            isMoreActive,
            <SquaresFour size={20} weight={isMoreActive ? 'fill' : 'regular'} aria-hidden="true" />,
          )}
        </div>
      </nav>
    </div>
  );
}
