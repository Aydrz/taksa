import { useMemo, type CSSProperties } from 'react';
import {
  ArrowDown,
  ArrowsClockwise,
  ArrowsLeftRight,
  ArrowUp,
  Bell,
  CaretDown,
  Eye,
  EyeSlash,
  MagnifyingGlass,
  Moon,
  Plus,
  Sun,
  X,
} from '@phosphor-icons/react';
import { computeMonthlySummary, filterTransactions } from '../data/balanceEngine';
import { todayIsoLocal } from '../data/defaultSeeds';
import { useAppUpdater } from '../hooks/useAppUpdater';
import { useKeyedAsyncAction } from '../hooks/useAsyncAction';
import { useTaksa } from '../hooks/useTaksaStore';
import { formatDayHeading, formatMoney } from '../utils/format';
import { LoadingSpinner } from '../components/ui/ActionButton';
import { AnimatedMoney } from '../components/ui/AnimatedMoney';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { TaksaMark } from '../components/ui/TaksaMark';
import { WalletAvatar } from '../components/wallet/WalletAvatar';

function getLocalGreeting(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat Pagi';
  if (h < 15) return 'Selamat Siang';
  if (h < 19) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function HomePage() {
  const {
    settings,
    activeBook,
    wallets,
    categories,
    transactions,
    dueReminders,
    selectedMonth,
    setActiveTab,
    openQuickAdd,
    togglePrivacyBlur,
    setTheme,
    setBookSwitcherOpen,
    confirmReminder,
  } = useTaksa();

  const reminderAction = useKeyedAsyncAction();
  const { bannerVisible, latestRelease, openUpdateSheet, dismissBanner } = useAppUpdater();
  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const isDark =
    settings?.theme === 'dark' ||
    (settings?.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const totalBalance = useMemo(
    () => wallets.reduce((sum, w) => sum + w.currentBalance, 0),
    [wallets],
  );
  const summary = useMemo(
    () => computeMonthlySummary(transactions, activeBook?.id ?? '', selectedMonth),
    [transactions, activeBook?.id, selectedMonth],
  );
  const recentTx = useMemo(
    () => filterTransactions(transactions, categories, {}).slice(0, 6),
    [transactions, categories],
  );

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);
  const todayISO = todayIsoLocal();
  const greeting = getLocalGreeting();

  return (
    <div className="flex flex-col gap-6">
      {/* 1:1 Behance Luminescent Hero Balance Card (living liquid silk aura + integrated greeting + 4 glass tiles) */}
      <section aria-label="Ringkasan saldo utama" className="taksa-hero-card p-5 pb-4 sm:p-6">
        <span aria-hidden="true" className="taksa-hero-silk-a" />
        <span aria-hidden="true" className="taksa-hero-silk-b" />
        <div className="relative z-10 flex flex-col gap-5">
          {/* Integrated Header Row inside Hero (exact Behance Home rhythm) */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              id="book-switcher"
              onClick={() => setBookSwitcherOpen(true)}
              aria-label={`Pilih buku kas aktif, saat ini ${activeBook ? `${activeBook.name} ${activeBook.currency}` : 'Pribadi'}`}
              className="flex items-center gap-3 min-w-0 text-left group"
            >
              <span className="w-11 h-11 rounded-full bg-black/28 border border-white/25 flex items-center justify-center shrink-0 shadow-inner">
                <TaksaMark size={20} monochrome className="text-white" />
              </span>
              <div className="min-w-0">
                <p className="text-[16px] font-medium leading-tight text-white truncate">
                  {greeting}
                </p>
                <p className="text-xs text-white/80 inline-flex items-center gap-1 mt-0.5 truncate max-w-[165px]">
                  <span className="truncate">
                    {activeBook ? `${activeBook.name} (${activeBook.currency})` : 'Buku Pribadi'}
                  </span>
                  <CaretDown size={13} weight="bold" aria-hidden="true" className="shrink-0 opacity-85" />
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                aria-label="Cari transaksi di riwayat"
                className="taksa-hero-icon-btn w-11 h-11 rounded-full flex items-center justify-center text-white active:scale-95 transition-transform"
              >
                <MagnifyingGlass size={19} weight="regular" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void setTheme(isDark ? 'light' : 'dark')}
                aria-label={isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
                className="taksa-hero-icon-btn relative w-11 h-11 rounded-full flex items-center justify-center text-white active:scale-95 transition-transform"
              >
                {isDark ? (
                  <Sun size={19} weight="duotone" aria-hidden="true" />
                ) : (
                  <Moon size={19} weight="duotone" aria-hidden="true" />
                )}
                {dueReminders.length > 0 ? (
                  <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[#FF6B6B] ring-2 ring-[#7D2DF9]" />
                ) : null}
              </button>
            </div>
          </div>

          {/* Centered Available Balance (1:1 Behance serene open layout without cluttered pill box) */}
          <div className="flex flex-col items-center text-center gap-1 pt-2 pb-1">
            <span className="text-[13px] font-normal text-white/80 tracking-wide">
              Saldo Tersedia
            </span>

            <div className="flex items-center justify-center gap-1.5">
              <h1 className="taksa-num text-[36px] sm:text-[42px] font-semibold tracking-[-0.03em] leading-none text-white">
                <AnimatedMoney value={totalBalance} currency={currency} masked={masked} />
              </h1>
              <button
                type="button"
                onClick={() => void togglePrivacyBlur()}
                aria-label={masked ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
                className="w-8 h-8 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/15 transition-colors"
              >
                {masked ? (
                  <EyeSlash size={17} weight="regular" aria-hidden="true" />
                ) : (
                  <Eye size={17} weight="regular" aria-hidden="true" />
                )}
              </button>
            </div>

            <p className="taksa-num text-[11.5px] text-white/75 mt-1">
              Masuk {formatMoney(summary.income, currency, { masked, compact: true })} · Keluar{' '}
              {formatMoney(summary.expense, currency, { masked, compact: true })}
            </p>
          </div>

          {/* 4 Frosted Quick-Action Tiles (Behance Add / Send / Request / Scan) */}
          <div className="grid grid-cols-4 gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => openQuickAdd('expense')}
              className="taksa-hero-tile min-h-[74px] active:scale-95 transition-transform flex flex-col items-center justify-center gap-1.5 px-1 text-white"
            >
              <Plus size={20} weight="regular" aria-hidden="true" />
              <span className="text-[11.5px] font-normal text-white/95">Catat</span>
            </button>
            <button
              type="button"
              onClick={() => openQuickAdd('expense')}
              className="taksa-hero-tile min-h-[74px] active:scale-95 transition-transform flex flex-col items-center justify-center gap-1.5 px-1 text-white"
            >
              <ArrowUp size={19} weight="regular" aria-hidden="true" />
              <span className="text-[11.5px] font-normal text-white/95">Keluar</span>
            </button>
            <button
              type="button"
              onClick={() => openQuickAdd('income')}
              className="taksa-hero-tile min-h-[74px] active:scale-95 transition-transform flex flex-col items-center justify-center gap-1.5 px-1 text-white"
            >
              <ArrowDown size={19} weight="regular" aria-hidden="true" />
              <span className="text-[11.5px] font-normal text-white/95">Masuk</span>
            </button>
            <button
              type="button"
              onClick={() => openQuickAdd('transfer')}
              className="taksa-hero-tile min-h-[74px] active:scale-95 transition-transform flex flex-col items-center justify-center gap-1.5 px-1 text-white"
            >
              <ArrowsLeftRight size={19} weight="regular" aria-hidden="true" />
              <span className="text-[11.5px] font-normal text-white/95">Transfer</span>
            </button>
          </div>
        </div>
      </section>

      {bannerVisible && latestRelease ? (
        <section
          aria-label="Pembaruan aplikasi tersedia"
          className="taksa-tx-card taksa-panel-enter p-3.5 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full bg-surface-alt flex items-center justify-center text-primary shrink-0">
              <ArrowsClockwise size={17} weight="bold" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink truncate taksa-num">
                Taksa v{latestRelease.version} tersedia
              </p>
              <p className="text-xs text-muted truncate">Ketuk untuk melihat dan memasang pembaruan</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={openUpdateSheet}
              className="min-h-[38px] px-3.5 rounded-full bg-[#8538FD] text-white text-xs font-semibold hover:opacity-90 active:scale-95 transition-[transform,opacity]"
            >
              Perbarui
            </button>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Tutup pemberitahuan pembaruan"
              className="w-9 h-9 rounded-full flex items-center justify-center text-muted hover:text-ink transition-colors"
            >
              <X size={15} weight="regular" aria-hidden="true" />
            </button>
          </div>
        </section>
      ) : null}

      {/* Circular Wallet Strip (Behance "People" horizontal row with luminous violet More button) */}
      <section aria-label="Daftar dompet aktif" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-medium text-ink tracking-tight">Dompet</h2>
          <button
            type="button"
            onClick={() => setActiveTab('wallets')}
            className="min-h-[36px] px-1 text-xs font-medium text-primary hover:underline"
          >
            Kelola
          </button>
        </div>

        <div className="flex items-start gap-3.5 overflow-x-auto taksa-no-scrollbar pb-1">
          {wallets.map((wallet, idx) => (
            <button
              key={wallet.id}
              type="button"
              onClick={() => setActiveTab('wallets')}
              style={{ '--stagger-i': Math.min(idx, 6) } as CSSProperties}
              className="taksa-stagger shrink-0 w-[68px] flex flex-col items-center gap-1.5 text-center group active:scale-95 transition-transform"
            >
              <WalletAvatar wallet={wallet} size="lg" />
              <span className="text-[11.5px] font-normal text-ink truncate w-full leading-tight">
                {wallet.name}
              </span>
              <span className="taksa-num text-[10.5px] text-muted truncate w-full leading-none">
                {formatMoney(wallet.currentBalance, currency, { masked, compact: true })}
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => setActiveTab('wallets')}
            className="shrink-0 w-[68px] flex flex-col items-center gap-1.5 text-center"
          >
            <span className="taksa-orb-btn w-[54px] h-[54px] rounded-full text-white flex items-center justify-center active:scale-95 transition-transform">
              <Plus size={22} weight="bold" aria-hidden="true" />
            </span>
            <span className="text-[11.5px] font-normal text-ink leading-tight">Tambah</span>
            <span className="text-[10.5px] text-muted leading-none">Dompet</span>
          </button>
        </div>
      </section>

      {/* Due Recurring Reminders (rendered only when active reminders are due) */}
      {dueReminders.length > 0 ? (
        <section aria-label="Pengingat tagihan jatuh tempo" className="flex flex-col gap-2.5">
          <h2 className="text-[15px] font-medium text-ink flex items-center gap-2">
            <Bell size={16} weight="duotone" className="text-warning" aria-hidden="true" />
            Rutin Jatuh Tempo
          </h2>
          <div className="flex flex-col gap-2">
            {dueReminders.map((rule) => {
              const busy = reminderAction.isBusy(rule.id);
              return (
                <div
                  key={rule.id}
                  className="taksa-tx-card px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{rule.title}</p>
                    <p className="text-xs text-muted taksa-num mt-0.5">
                      {rule.nextRunDate} · {formatMoney(rule.amount, currency, { masked })}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    aria-busy={busy || undefined}
                    onClick={() => void reminderAction.run(rule.id, () => confirmReminder(rule.id))}
                    className="taksa-cta-pill shrink-0 min-h-[40px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 active:scale-95 disabled:opacity-60"
                  >
                    {busy ? <LoadingSpinner size={13} /> : null}
                    <span>{busy ? 'Mencatat...' : 'Catat'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Recent Transactions (Behance individual floating dark pill-cards) */}
      <section aria-label="Transaksi terbaru" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-medium text-ink tracking-tight">Transaksi Terbaru</h2>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className="min-h-[36px] px-1 text-xs font-medium text-primary hover:underline"
          >
            Lihat semua
          </button>
        </div>

        {recentTx.length === 0 ? (
          <div className="taksa-card p-6 text-center flex flex-col items-center gap-3">
            <p className="text-sm font-medium text-ink">Belum ada transaksi di buku ini</p>
            <p className="text-xs text-muted max-w-[260px]">
              Catat pengeluaran, pemasukan, atau transfer pertama Anda dalam tiga detik.
            </p>
            <button
              type="button"
              onClick={() => openQuickAdd('expense')}
              className="taksa-cta-pill min-h-[46px] px-5 rounded-full text-sm font-semibold"
            >
              Catat Transaksi Pertama
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {recentTx.map((tx, idx) => {
              const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : null;
              const fromW = walletMap.get(tx.walletId);
              const toW = tx.toWalletId ? walletMap.get(tx.toWalletId) : null;
              const title =
                tx.type === 'transfer'
                  ? `${fromW?.name ?? 'Dompet'} -> ${toW?.name ?? 'Dompet'}`
                  : tx.note || cat?.name || 'Transaksi';

              const amountSigned =
                tx.type === 'income' ? tx.amount : tx.type === 'expense' ? -tx.amount : tx.amount;

              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => openQuickAdd(tx.type, tx)}
                  style={{ '--stagger-i': Math.min(idx, 6) } as CSSProperties}
                  className="taksa-tx-card taksa-stagger w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:border-[#8538FD]/35 active:scale-[0.985] transition-[transform,border-color] duration-200 ease-[var(--ease-taksa)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-11 h-11 rounded-full bg-[var(--taksa-well-bg)] flex items-center justify-center shrink-0">
                      <CategoryIcon
                        name={tx.type === 'transfer' ? 'ArrowLeftRight' : (cat?.icon ?? 'Tag')}
                        size={18}
                        color={tx.type === 'transfer' ? '#A67EFF' : cat?.color}
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-medium text-ink truncate leading-snug">
                        {title}
                      </p>
                      <p className="text-[11.5px] text-muted truncate mt-0.5">
                        {formatDayHeading(tx.date, todayISO)}, {tx.time}
                        {tx.note && cat ? ` · ${cat.name}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`taksa-num text-[14.5px] font-semibold leading-snug ${
                        tx.type === 'income'
                          ? 'text-success'
                          : tx.type === 'expense'
                            ? 'text-danger'
                            : 'text-ink'
                      }`}
                    >
                      {tx.type === 'transfer'
                        ? formatMoney(tx.amount, currency, { masked })
                        : formatMoney(amountSigned, currency, { masked, signed: true })}
                    </p>
                    <p className="text-[11px] text-muted truncate max-w-[110px] mt-0.5">
                      {fromW?.name ?? '-'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
