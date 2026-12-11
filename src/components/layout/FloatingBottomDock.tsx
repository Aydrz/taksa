import {
  ArrowsLeftRight,
  House,
  Plus,
  Pulse,
  SquaresFour,
} from '@phosphor-icons/react';
import { useAppUpdater } from '../../hooks/useAppUpdater';
import { useTaksa, type ActiveTab } from '../../hooks/useTaksaStore';

const MORE_SUB_TABS: ActiveTab[] = ['more', 'wallets', 'recurring', 'goals', 'debts', 'settings'];

export function FloatingBottomDock() {
  const { activeTab, setActiveTab, openQuickAdd } = useTaksa();
  const { updateAvailable } = useAppUpdater();

  const isMoreActive = MORE_SUB_TABS.includes(activeTab);

  const navBtn = (
    tab: ActiveTab,
    label: string,
    active: boolean,
    icon: React.ReactNode,
    hasIndicator = false,
  ) => (
    <button
      type="button"
      onClick={() => setActiveTab(tab)}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      className={`relative w-12 h-12 rounded-full flex items-center justify-center transition-[transform,background-color,color,box-shadow] duration-220 ease-[var(--ease-taksa)] active:scale-90 ${
        active
          ? 'bg-ink text-bg scale-[1.04] shadow-[0_6px_16px_rgba(255,255,255,0.2)]'
          : 'bg-[var(--taksa-dock-well)] text-muted hover:text-ink hover:scale-[1.02]'
      }`}
    >
      {icon}
      {hasIndicator ? (
        <span
          aria-hidden="true"
          className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#8538FD]"
        />
      ) : null}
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
            updateAvailable ? 'Lainnya, pembaruan tersedia' : 'Lainnya',
            isMoreActive,
            <SquaresFour size={20} weight={isMoreActive ? 'fill' : 'regular'} aria-hidden="true" />,
            updateAvailable,
          )}
        </div>
      </nav>
    </div>
  );
}
