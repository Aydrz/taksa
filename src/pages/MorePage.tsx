import {
  CaretRight,
  CreditCard,
  GearSix,
  HandCoins,
  ListChecks,
  PiggyBank,
  Repeat,
} from '@phosphor-icons/react';
import { computePlanCashflowSummary } from '../data/planService';
import { useAppUpdater } from '../hooks/useAppUpdater';
import { useTaksa, type ActiveTab } from '../hooks/useTaksaStore';
import { formatMoney } from '../utils/format';

export function MorePage() {
  const { setActiveTab, activeBook, wallets, books, recurringRules, goals, debts, spendingPlans, settings } =
    useTaksa();
  const { updateAvailable, latestRelease, installed } = useAppUpdater();
  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const activePlans = spendingPlans.filter((p) => p.status === 'active');
  const planCashflow = computePlanCashflowSummary(spendingPlans, true);

  const items: Array<{
    tab: ActiveTab;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      tab: 'wallets',
      title: 'Dompet & Buku Kas',
      subtitle: `${wallets.length} dompet aktif · ${books.length} buku kas`,
      icon: <CreditCard size={20} weight="duotone" aria-hidden="true" />,
    },
    {
      tab: 'plans',
      title: 'Rencana Arus Kas',
      subtitle:
        activePlans.length > 0
          ? `${activePlans.length} rencana aktif · Sisa ${formatMoney(planCashflow.projectedBalance, currency, { masked, compact: true, signed: planCashflow.projectedBalance !== 0 })}`
          : 'Simulasi uang masuk & pengeluaran terencana',
      icon: <ListChecks size={20} weight="duotone" aria-hidden="true" />,
    },
    {
      tab: 'recurring',
      title: 'Transaksi Rutin',
      subtitle: `${recurringRules.filter((r) => r.isActive).length} jadwal aktif`,
      icon: <Repeat size={20} weight="duotone" aria-hidden="true" />,
    },
    {
      tab: 'goals',
      title: 'Target Tabungan',
      subtitle: `${goals.filter((g) => g.status === 'active').length} target berjalan`,
      icon: <PiggyBank size={20} weight="duotone" aria-hidden="true" />,
    },
    {
      tab: 'debts',
      title: 'Utang & Piutang',
      subtitle: `${debts.filter((d) => d.status === 'open').length} catatan berjalan`,
      icon: <HandCoins size={20} weight="duotone" aria-hidden="true" />,
    },
    {
      tab: 'settings',
      title: 'Pengaturan, Ekspor & PIN',
      subtitle:
        updateAvailable && latestRelease
          ? `Tersedia pembaruan v${latestRelease.version} · Backup & PIN`
          : `${installed ? `v${installed.version} · ` : ''}${
              settings?.pinEnabled
                ? 'Kunci PIN aktif · CSV & Backup JSON'
                : 'Kategori, CSV, Backup JSON & PIN'
            }`,
      icon: <GearSix size={20} weight="duotone" aria-hidden="true" />,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      <h1 className="taksa-title text-[34px] text-ink pt-1">
        <span className="block">Menu</span>
        <span className="block taksa-title-muted">Lainnya</span>
      </h1>

      <div className="flex flex-col gap-2.5">
        {items.map((item) => (
          <button
            key={item.tab}
            type="button"
            onClick={() => setActiveTab(item.tab)}
            className="taksa-tx-card w-full p-4 flex items-center justify-between gap-3 text-left hover:border-[#8538FD]/35 active:scale-[0.99] transition-[transform,border-color]"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-full bg-[var(--taksa-well-bg)] flex items-center justify-center text-primary shrink-0">
                {item.icon}
              </span>
              <div className="min-w-0">
                <p className="text-[14.5px] font-medium text-ink truncate">{item.title}</p>
                <p className="text-xs text-muted truncate mt-0.5">{item.subtitle}</p>
              </div>
            </div>
            <CaretRight size={16} weight="bold" className="text-muted shrink-0" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}
