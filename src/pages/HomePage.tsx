import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  ArrowCounterClockwise,
  ArrowDown,
  ArrowsClockwise,
  ArrowsLeftRight,
  ArrowUp,
  Bell,
  CaretDown,
  Check,
  ClipboardText,
  Eye,
  EyeSlash,
  ListChecks,
  MagnifyingGlass,
  Microphone,
  Moon,
  PaperPlaneTilt,
  Plus,
  Scan,
  SlidersHorizontal,
  StopCircle,
  Sun,
  X,
} from '@phosphor-icons/react';
import {
  computeDailySafeSpend,
  computeMonthlySummary,
  filterTransactions,
} from '../data/balanceEngine';
import { currentTimeLocal, todayIsoLocal } from '../data/defaultSeeds';
import { computePlanMetrics } from '../data/planService';
import { parseSmartEntryText } from '../data/smartParser';
import { computeSubscriptionAudit } from '../data/subscriptionAudit';
import { useAppUpdater } from '../hooks/useAppUpdater';
import { useAsyncAction, useKeyedAsyncAction } from '../hooks/useAsyncAction';
import { useTaksa } from '../hooks/useTaksaStore';
import type { DashboardSectionId } from '../types/finance';
import { formatDayHeading, formatMoney } from '../utils/format';
import { describeTransferDisplay } from '../utils/transferDisplay';
import {
  startVoiceLedgerSession,
  type VoiceSessionHandle,
} from '../utils/voiceLedger';
import { MarketWatchlistCard } from '../components/market/MarketWatchlistCard';
import { LoadingSpinner } from '../components/ui/ActionButton';
import { AnimatedMoney } from '../components/ui/AnimatedMoney';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { TaksaMark } from '../components/ui/TaksaMark';
import { WalletAvatar } from '../components/wallet/WalletAvatar';

export function HomePage() {
  const {
    settings,
    homeDashboard,
    resetHomeDashboard,
    setDashboardEditorOpen,
    books,
    activeBook,
    wallets,
    allBooksWallets,
    categories,
    transactions,
    budgets,
    recurringRules,
    dueReminders,
    spendingPlans,
    pendingCaptures,
    quickPresets,
    selectedMonth,
    setActiveTab,
    openQuickAdd,
    setPendingReviewOpen,
    setReceiptScanOpen,
    setPresetsSheetOpen,
    executeQuickPreset,
    confirmPendingCapture,
    dismissPendingCapture,
    saveMultipleTransactions,
    togglePrivacyBlur,
    setTheme,
    setBookSwitcherOpen,
    confirmReminder,
    notify,
  } = useTaksa();

  const [quickChatText, setQuickChatText] = useState('');
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceStopping, setVoiceStopping] = useState(false);
  const [ringReady, setRingReady] = useState(false);
  const heroRef = useRef<HTMLElement | null>(null);
  const voiceSessionRef = useRef<VoiceSessionHandle | null>(null);
  const quickChatAction = useAsyncAction();
  const presetAction = useKeyedAsyncAction();
  const pendingAction = useKeyedAsyncAction();
  const reminderAction = useKeyedAsyncAction();

  const visibleSections = useMemo(
    () => homeDashboard.sections.filter((s) => s.visible),
    [homeDashboard.sections],
  );
  const heroVisible = useMemo(
    () => visibleSections.some((s) => s.id === 'hero'),
    [visibleSections],
  );
  const quickChatVisible = useMemo(
    () => visibleSections.some((s) => s.id === 'quickChat'),
    [visibleSections],
  );

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setRingReady(true));
    return () => {
      window.cancelAnimationFrame(id);
      voiceSessionRef.current?.abort();
      voiceSessionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if ((!quickChatVisible || !homeDashboard.quickChatShowVoice) && voiceListening) {
      voiceSessionRef.current?.abort();
      voiceSessionRef.current = null;
      setVoiceListening(false);
      setVoiceStopping(false);
    }
  }, [homeDashboard.quickChatShowVoice, quickChatVisible, voiceListening]);

  const handleToggleVoice = () => {
    if (voiceListening) {
      if (voiceStopping) return;
      setVoiceStopping(true);
      voiceSessionRef.current?.stop();
      return;
    }
    setVoiceListening(true);
    setVoiceStopping(false);
    voiceSessionRef.current = startVoiceLedgerSession({
      onInterim: (text) => {
        setQuickChatText(text);
      },
      onFinal: (normalized) => {
        setQuickChatText(normalized);
        setVoiceListening(false);
        setVoiceStopping(false);
        voiceSessionRef.current = null;
      },
      onError: (msg) => {
        setVoiceListening(false);
        setVoiceStopping(false);
        voiceSessionRef.current = null;
        notify(msg);
      },
      onEnd: () => {
        setVoiceListening(false);
        setVoiceStopping(false);
        voiceSessionRef.current = null;
      },
    });
  };

  const handleHeroPointerMove = (e: PointerEvent<HTMLElement>) => {
    const el = heroRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    el.style.setProperty('--hero-mx', `${x.toFixed(1)}%`);
    el.style.setProperty('--hero-my', `${y.toFixed(1)}%`);
    el.style.setProperty('--hero-spot-opacity', '1');
  };

  const handleHeroPointerLeave = () => {
    heroRef.current?.style.setProperty('--hero-spot-opacity', '0');
  };

  const { bannerVisible, latestRelease, openUpdateSheet, dismissBanner } = useAppUpdater();
  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const isDark =
    settings?.theme === 'dark' ||
    (settings?.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const cycleStartDay = activeBook?.cycleStartDay ?? 1;
  const todayISO = todayIsoLocal();

  const totalBalance = useMemo(
    () => wallets.reduce((sum, w) => sum + w.currentBalance, 0),
    [wallets],
  );
  const summary = useMemo(
    () => computeMonthlySummary(transactions, activeBook?.id ?? '', selectedMonth, cycleStartDay),
    [transactions, activeBook?.id, selectedMonth, cycleStartDay],
  );
  const dailySafe = useMemo(
    () =>
      computeDailySafeSpend(
        transactions,
        budgets,
        activeBook?.id ?? '',
        todayISO,
        cycleStartDay,
      ),
    [transactions, budgets, activeBook?.id, todayISO, cycleStartDay],
  );
  const quickChatPreview = useMemo(() => {
    const trimmed = quickChatText.trim();
    if (!trimmed || !activeBook || wallets.length === 0) return [];
    return parseSmartEntryText(trimmed, {
      bookId: activeBook.id,
      wallets,
      categories,
      transactions,
      defaultDate: todayISO,
      defaultTime: currentTimeLocal(),
      source: 'chat',
    });
  }, [quickChatText, activeBook, wallets, categories, transactions, todayISO]);

  const recentTx = useMemo(
    () => filterTransactions(transactions, categories, {}).slice(0, homeDashboard.recentLimit),
    [transactions, categories, homeDashboard.recentLimit],
  );
  const billAudit = useMemo(
    () =>
      computeSubscriptionAudit(
        transactions,
        recurringRules,
        categories,
        activeBook?.id ?? '',
        todayISO,
      ),
    [activeBook?.id, categories, recurringRules, todayISO, transactions],
  );
  const h1BillsTomorrow = useMemo(
    () => billAudit.upcomingH1Alerts.filter((a) => a.daysUntil === 1),
    [billAudit.upcomingH1Alerts],
  );
  const activePlansOverview = useMemo(() => {
    const active = spendingPlans.filter((p) => p.status === 'active');
    let pendingItems = 0;
    let projectedNet = 0;
    for (const plan of active) {
      const m = computePlanMetrics(plan, true);
      pendingItems += m.pendingCount;
      projectedNet += m.projectedNet;
    }
    return {
      count: active.length,
      pendingItems,
      projectedNet,
      firstTitle: active[0]?.title ?? '',
    };
  }, [spendingPlans]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const walletMap = useMemo(() => new Map(allBooksWallets.map((w) => [w.id, w])), [allBooksWallets]);
  const bookMap = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const handleQuickChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (quickChatAction.busy) return;
    if (voiceListening) {
      voiceSessionRef.current?.abort();
      voiceSessionRef.current = null;
      setVoiceListening(false);
      setVoiceStopping(false);
    }
    const trimmed = quickChatText.trim();
    if (!trimmed) {
      openQuickAdd('expense', null, 'chat');
      return;
    }
    if (quickChatPreview.length === 0) {
      notify('Nominal belum terbaca. Contoh: kopi 25rb gopay');
      return;
    }
    const saved = await quickChatAction.run(async () => {
      await saveMultipleTransactions(
        quickChatPreview.map((item) => ({
          type: item.type,
          amount: item.amount,
          walletId: item.walletId,
          toWalletId: item.toWalletId,
          categoryId: item.categoryId,
          date: item.date,
          time: item.time,
          note: item.note,
          adminFee: 0,
        })),
      );
      return true;
    });
    if (saved) {
      setQuickChatText('');
    }
  };

  const ringRadius = 25;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringPercent = Math.max(0, Math.min(100, dailySafe.todayPercent));
  const ringDashOffset = ringCircumference * (1 - ringPercent / 100);
  const dailyExceeded =
    dailySafe.todayRemaining !== null && dailySafe.todayRemaining < 0;

  const renderSection = (id: DashboardSectionId, sectionIndex: number): ReactNode => {
    const enterStyle = { '--section-i': Math.min(sectionIndex, 6) } as CSSProperties;

    switch (id) {
      case 'hero': {
        const hasCenterContent = homeDashboard.heroShowBalance || homeDashboard.heroShowCashflow;
        const heroActionCount =
          1 +
          (homeDashboard.heroShowSearchButton ? 1 : 0) +
          (homeDashboard.heroShowThemeButton ? 1 : 0);
        const iconBtnSize = heroActionCount >= 3 ? 'w-9 h-9' : 'w-10 h-10';

        return (
          <section
            key="hero"
            ref={heroRef}
            onPointerMove={handleHeroPointerMove}
            onPointerLeave={handleHeroPointerLeave}
            aria-label="Ringkasan saldo utama"
            style={enterStyle}
            className="taksa-hero-card taksa-section-enter p-5 pb-4 sm:p-6"
          >
            <span aria-hidden="true" className="taksa-hero-spotlight" />
            <span aria-hidden="true" className="taksa-card-glint pointer-events-none z-[2]" />
            <div className="relative z-10 flex flex-col gap-5">
              {/* Context-first Header Row: Active Book + Active Cycle Period */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  id="book-switcher"
                  onClick={() => setBookSwitcherOpen(true)}
                  aria-label={`Pilih buku kas aktif, saat ini ${activeBook ? `${activeBook.name} ${activeBook.currency}` : 'Pribadi'}`}
                  className="flex items-center gap-3 min-w-0 text-left group"
                >
                  <span className="w-10 h-10 rounded-xl bg-black/26 border border-white/22 flex items-center justify-center shrink-0">
                    <TaksaMark size={19} monochrome className="text-white" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium leading-tight text-white inline-flex items-center gap-1 max-w-[165px]">
                      <span className="truncate">
                        {activeBook ? `Buku ${activeBook.name}` : 'Buku Pribadi'}
                      </span>
                      <CaretDown size={13} weight="bold" aria-hidden="true" className="shrink-0 opacity-85" />
                    </p>
                    <p className="taksa-num text-[11.5px] text-white/75 mt-0.5 truncate max-w-[165px]">
                      {dailySafe.cycle.label} · {currency}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {homeDashboard.heroShowSearchButton ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab('history')}
                      aria-label="Cari transaksi di riwayat"
                      className={`taksa-hero-icon-btn ${iconBtnSize} rounded-xl flex items-center justify-center text-white active:scale-95`}
                    >
                      <MagnifyingGlass size={17} weight="regular" aria-hidden="true" />
                    </button>
                  ) : null}
                  {homeDashboard.heroShowThemeButton ? (
                    <button
                      type="button"
                      onClick={() => void setTheme(isDark ? 'light' : 'dark')}
                      aria-label={isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
                      className={`taksa-hero-icon-btn relative ${iconBtnSize} rounded-xl flex items-center justify-center text-white active:scale-95`}
                    >
                      {isDark ? (
                        <Sun size={17} weight="duotone" aria-hidden="true" />
                      ) : (
                        <Moon size={17} weight="duotone" aria-hidden="true" />
                      )}
                      {dueReminders.length > 0 ? (
                        <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FF6B6B]" />
                      ) : null}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setDashboardEditorOpen(true)}
                    aria-label="Edit dashboard utama"
                    className={`taksa-hero-icon-btn ${iconBtnSize} rounded-xl flex items-center justify-center text-white active:scale-95`}
                  >
                    <SlidersHorizontal size={17} weight="regular" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Centered Available Balance & Monthly Cashflow */}
              {hasCenterContent ? (
                <div className="flex flex-col items-center text-center gap-1.5 pt-1 pb-1">
                  {homeDashboard.heroShowBalance ? (
                    <>
                      <span className="text-[12.5px] font-normal text-white/75">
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
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/14 transition-colors"
                        >
                          {masked ? (
                            <EyeSlash size={17} weight="regular" aria-hidden="true" />
                          ) : (
                            <Eye size={17} weight="regular" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </>
                  ) : null}

                  {homeDashboard.heroShowCashflow ? (
                    <div className="taksa-num inline-flex items-center gap-3 text-[11.5px] text-white/85 pt-0.5">
                      <span>Masuk {formatMoney(summary.income, currency, { masked, compact: true })}</span>
                      <span aria-hidden="true" className="w-px h-3 bg-white/25" />
                      <span>Keluar {formatMoney(summary.expense, currency, { masked, compact: true })}</span>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* 4 Frosted Quick-Action Tiles */}
              {homeDashboard.heroShowQuickActions ? (
                <div className="grid grid-cols-4 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => openQuickAdd('expense')}
                    className="taksa-hero-tile group min-h-[74px] flex flex-col items-center justify-center gap-1.5 px-1 text-white"
                  >
                    <ArrowUp size={19} weight="regular" aria-hidden="true" className="transition-transform duration-200 ease-[var(--ease-taksa)] group-hover:-translate-y-0.5" />
                    <span className="text-[11.5px] font-normal text-white/95">Keluar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickAdd('income')}
                    className="taksa-hero-tile group min-h-[74px] flex flex-col items-center justify-center gap-1.5 px-1 text-white"
                  >
                    <ArrowDown size={19} weight="regular" aria-hidden="true" className="transition-transform duration-200 ease-[var(--ease-taksa)] group-hover:translate-y-0.5" />
                    <span className="text-[11.5px] font-normal text-white/95">Masuk</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickAdd('transfer')}
                    className="taksa-hero-tile group min-h-[74px] flex flex-col items-center justify-center gap-1.5 px-1 text-white"
                  >
                    <ArrowsLeftRight size={19} weight="regular" aria-hidden="true" className="transition-transform duration-200 ease-[var(--ease-taksa)] group-hover:scale-110" />
                    <span className="text-[11.5px] font-normal text-white/95">Transfer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiptScanOpen(true)}
                    className="taksa-hero-tile group min-h-[74px] flex flex-col items-center justify-center gap-1.5 px-1 text-white"
                  >
                    <Scan size={20} weight="regular" aria-hidden="true" className="transition-transform duration-200 ease-[var(--ease-taksa)] group-hover:scale-110" />
                    <span className="text-[11.5px] font-normal text-white/95">Scan</span>
                  </button>
                </div>
              ) : null}
            </div>
          </section>
        );
      }

      case 'quickChat':
        return (
          <section
            key="quickChat"
            aria-label="Catat transaksi cepat dengan kalimat"
            style={enterStyle}
            className="taksa-section-enter flex flex-col gap-2"
          >
            <form onSubmit={(e) => void handleQuickChatSubmit(e)} className="flex items-center gap-2">
              <div className="taksa-card flex-1 min-w-0 flex items-center gap-2 rounded-2xl pl-3.5 pr-1.5 py-1.5 min-h-[50px] focus-within:border-[#8538FD]/60 transition-colors duration-200">
                <label htmlFor="home-quick-chat" className="sr-only">
                  Catat cepat pakai kalimat
                </label>
                <input
                  id="home-quick-chat"
                  type="text"
                  value={quickChatText}
                  onChange={(e) => setQuickChatText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.nativeEvent.isComposing) {
                      e.preventDefault();
                    }
                  }}
                  placeholder={
                    voiceListening
                      ? 'Merekam... ketuk Stop saat selesai'
                      : 'kopi 25rb gopay, bensin 30rb'
                  }
                  className="w-full min-w-0 bg-transparent text-[13.5px] text-ink placeholder:text-muted focus:outline-none"
                />
                {homeDashboard.quickChatShowVoice ? (
                  <button
                    type="button"
                    onClick={handleToggleVoice}
                    disabled={voiceStopping}
                    aria-pressed={voiceListening}
                    aria-label={voiceListening ? 'Hentikan rekam suara' : 'Catat transaksi pakai suara'}
                    className={`h-9 rounded-[11px] flex items-center justify-center shrink-0 active:scale-95 transition-colors disabled:opacity-70 ${
                      voiceListening
                        ? 'px-2.5 gap-1 bg-danger text-white text-[11.5px] font-semibold'
                        : 'w-9 text-muted hover:text-ink hover:bg-surface-alt'
                    }`}
                  >
                    {voiceListening ? (
                      <>
                        <StopCircle size={15} weight="fill" aria-hidden="true" />
                        <span>{voiceStopping ? 'Menyimpan' : 'Stop'}</span>
                      </>
                    ) : (
                      <Microphone size={17} weight="duotone" aria-hidden="true" />
                    )}
                  </button>
                ) : null}
                <button
                  type="submit"
                  disabled={quickChatAction.busy}
                  aria-label="Kirim catatan cepat"
                  className="taksa-cta-pill w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 active:scale-95 disabled:opacity-60"
                >
                  {quickChatAction.busy ? (
                    <LoadingSpinner size={15} />
                  ) : (
                    <PaperPlaneTilt size={16} weight="fill" aria-hidden="true" />
                  )}
                </button>
              </div>

              {homeDashboard.quickChatShowPendingButton ? (
                <button
                  type="button"
                  onClick={() => setPendingReviewOpen(true)}
                  aria-label={
                    pendingCaptures.length > 0
                      ? `Buka antrean perlu dicek (${pendingCaptures.length} item)`
                      : 'Tempel notifikasi bank atau buka antrean perlu dicek'
                  }
                  className="taksa-circle-btn relative w-[50px] h-[50px] rounded-2xl flex items-center justify-center text-ink hover:border-[#8538FD]/45 active:scale-95 shrink-0"
                >
                  <ClipboardText size={19} weight="duotone" aria-hidden="true" />
                  {pendingCaptures.length > 0 ? (
                    <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#8538FD] text-white text-[10.5px] font-bold flex items-center justify-center taksa-num">
                      {pendingCaptures.length}
                    </span>
                  ) : null}
                </button>
              ) : null}
            </form>

            {voiceListening ? (
              <p className="text-[11px] font-medium text-danger px-1">
                Mikrofon aktif · ketuk Stop saat selesai bicara
              </p>
            ) : null}

            {quickChatPreview.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 px-1">
                {quickChatPreview.slice(0, 3).map((item) => {
                  const w = walletMap.get(item.walletId);
                  const signed =
                    item.type === 'income'
                      ? item.amount
                      : item.type === 'expense'
                        ? -item.amount
                        : item.amount;
                  return (
                    <span
                      key={item.id}
                      className="taksa-chip-pop inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-[11px] text-ink taksa-num"
                    >
                      <span className="truncate max-w-[115px] font-medium">{item.note}</span>
                      <span
                        className={
                          item.type === 'income'
                            ? 'text-success font-semibold'
                            : item.type === 'expense'
                              ? 'text-danger font-semibold'
                              : 'text-primary font-semibold'
                        }
                      >
                        {item.type === 'transfer'
                          ? formatMoney(item.amount, currency, { masked, compact: true })
                          : formatMoney(signed, currency, { masked, compact: true, signed: true })}
                      </span>
                      {w ? <span className="text-muted">· {w.name}</span> : null}
                    </span>
                  );
                })}
                {quickChatPreview.length > 3 ? (
                  <span className="text-[11px] text-muted taksa-num">
                    +{quickChatPreview.length - 3} lainnya
                  </span>
                ) : null}
              </div>
            ) : null}
          </section>
        );

      case 'quickPresets':
        return (
          <section
            key="quickPresets"
            aria-label="Preset transaksi satu ketuk"
            style={enterStyle}
            className="taksa-section-enter flex items-center gap-1.5 overflow-x-auto taksa-no-scrollbar pt-0.5 pb-0.5"
          >
            {quickPresets.map((preset) => {
              const busy = presetAction.isBusy(preset.id);
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={busy}
                  aria-busy={busy || undefined}
                  onClick={() => void presetAction.run(preset.id, () => executeQuickPreset(preset))}
                  className="shrink-0 min-h-[34px] px-2.5 rounded-[10px] bg-surface border border-[var(--taksa-border-subtle)] hover:border-[#8538FD]/50 active:scale-95 disabled:opacity-60 inline-flex items-center gap-1.5 transition-[border-color,transform,opacity]"
                >
                  {busy ? <LoadingSpinner size={11} /> : null}
                  <span className="text-[11.5px] font-medium text-ink">{preset.label}</span>
                  <span
                    className={`taksa-num text-[11px] font-medium ${
                      preset.type === 'income' ? 'text-success' : 'text-muted'
                    }`}
                  >
                    {formatMoney(preset.amount, currency, { masked, compact: true })}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setPresetsSheetOpen(true)}
              aria-label="Atur preset transaksi cepat"
              className="shrink-0 min-h-[34px] px-2.5 rounded-[10px] border border-dashed border-[var(--taksa-border)] text-[11.5px] font-medium text-muted hover:text-ink hover:border-[#8538FD]/50 inline-flex items-center gap-1 active:scale-95 transition-colors"
            >
              <SlidersHorizontal size={12} weight="bold" aria-hidden="true" />
              <span>Preset</span>
            </button>
          </section>
        );

      case 'dailySafe':
        return (
          <section
            key="dailySafe"
            aria-label="Kendali pengeluaran harian"
            style={enterStyle}
            className="taksa-card taksa-section-enter px-3.5 py-3.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-[58px] h-[58px] shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 60 60" className="w-[58px] h-[58px] -rotate-90" aria-hidden="true">
                  <circle
                    cx="30"
                    cy="30"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--taksa-well-bg)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="30"
                    cy="30"
                    r={ringRadius}
                    fill="none"
                    stroke={dailyExceeded ? '#FE8477' : '#8538FD'}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={
                      !ringReady
                        ? ringCircumference
                        : dailySafe.dailyAllowance !== null
                          ? ringDashOffset
                          : ringCircumference * 0.72
                    }
                    className="transition-[stroke-dashoffset] duration-700 ease-[var(--ease-taksa)]"
                  />
                </svg>
                <span className="absolute text-[11px] font-semibold text-ink taksa-num">
                  {dailySafe.dailyAllowance !== null ? `${Math.min(999, dailySafe.todayPercent)}%` : `${dailySafe.daysToPayday}h`}
                </span>
              </div>

              <div className="min-w-0">
                <p className="text-[11.5px] text-muted truncate">
                  Hari ini · {dailySafe.cycle.shortLabel}
                </p>
                <p className="taksa-num text-[17px] font-semibold text-ink leading-tight mt-0.5">
                  <AnimatedMoney value={dailySafe.todayExpense} currency={currency} masked={masked} />
                </p>
                {dailySafe.dailyAllowance !== null ? (
                  <p
                    className={`taksa-num text-[11.5px] mt-0.5 truncate ${
                      dailyExceeded ? 'text-danger font-medium' : 'text-muted'
                    }`}
                  >
                    {dailyExceeded
                      ? `Lewat ${formatMoney(Math.abs(dailySafe.todayRemaining ?? 0), currency, { masked, compact: true })} dari ${formatMoney(dailySafe.dailyAllowance, currency, { masked, compact: true })}/hr`
                      : `Sisa jatah ${formatMoney(dailySafe.todayRemaining ?? 0, currency, { masked, compact: true })} · ${dailySafe.daysToPayday} hr`}
                  </p>
                ) : (
                  <p className="taksa-num text-[11.5px] text-muted mt-0.5 truncate">
                    Rata-rata {formatMoney(dailySafe.dailyAvgSpend, currency, { masked, compact: true })}/hr · {dailySafe.daysToPayday} hr
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('budget')}
              className="min-h-[36px] px-2.5 rounded-[10px] text-xs font-medium text-primary hover:bg-surface-alt shrink-0 transition-colors"
            >
              {dailySafe.dailyAllowance !== null ? 'Anggaran' : 'Atur batas'}
            </button>
          </section>
        );

      case 'pendingCaptures':
        if (pendingCaptures.length === 0) return null;
        return (
          <section
            key="pendingCaptures"
            aria-label="Antrean transaksi perlu dicek"
            style={enterStyle}
            className="taksa-section-enter flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-medium text-ink tracking-tight flex items-center gap-2">
                <span>Perlu Dicek</span>
                <span className="taksa-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#8538FD]/16 text-primary">
                  {pendingCaptures.length}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setPendingReviewOpen(true)}
                className="min-h-[36px] px-1 text-xs font-medium text-primary hover:underline"
              >
                Tinjau semua
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {pendingCaptures.slice(0, 2).map((item) => {
                const busy = pendingAction.isBusy(item.id);
                const w = walletMap.get(item.walletId);
                const cat = item.categoryId ? categoryMap.get(item.categoryId) : null;
                const signed =
                  item.type === 'income'
                    ? item.amount
                    : item.type === 'expense'
                      ? -item.amount
                      : item.amount;

                return (
                  <div
                    key={item.id}
                    className="taksa-tx-card px-3.5 py-3 flex items-center justify-between gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => setPendingReviewOpen(true)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-[14px] font-medium text-ink truncate">{item.note}</p>
                      <p className="taksa-num text-[11.5px] text-muted truncate mt-0.5">
                        <span
                          className={
                            item.type === 'income'
                              ? 'text-success font-semibold'
                              : item.type === 'expense'
                                ? 'text-danger font-semibold'
                                : 'text-ink font-semibold'
                          }
                        >
                          {item.type === 'transfer'
                            ? formatMoney(item.amount, currency, { masked })
                            : formatMoney(signed, currency, { masked, signed: true })}
                        </span>
                        {' · '}
                        {w?.name ?? 'Dompet'}
                        {cat ? ` · ${cat.name}` : ''}
                      </p>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void pendingAction.run(item.id, () => confirmPendingCapture(item.id))
                        }
                        className="taksa-cta-pill min-h-[38px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 active:scale-95 disabled:opacity-60"
                      >
                        {busy ? <LoadingSpinner size={12} /> : <Check size={13} weight="bold" aria-hidden="true" />}
                        <span>Benar</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void pendingAction.run(item.id, () => dismissPendingCapture(item.id))
                        }
                        aria-label={`Abaikan ${item.note}`}
                        className="w-9 h-9 rounded-full bg-surface-alt flex items-center justify-center text-muted hover:text-ink active:scale-95 disabled:opacity-50"
                      >
                        <X size={14} weight="bold" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );

      case 'updateBanner':
        if (!bannerVisible || !latestRelease) return null;
        return (
          <section
            key="updateBanner"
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
        );

      case 'wallets':
        return (
          <section
            key="wallets"
            aria-label="Daftar dompet aktif"
            style={enterStyle}
            className="taksa-section-enter flex flex-col gap-3"
          >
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
                  <span className="transition-transform duration-220 ease-[var(--ease-taksa)] group-hover:-translate-y-0.5">
                    <WalletAvatar wallet={wallet} size="lg" />
                  </span>
                  <span className="text-[11.5px] font-normal text-ink truncate w-full leading-tight">
                    {wallet.name}
                  </span>
                  <span className="taksa-num text-[11px] font-medium text-muted truncate w-full leading-tight">
                    {formatMoney(wallet.currentBalance, currency, { masked, compact: true })}
                  </span>
                </button>
              ))}

              {homeDashboard.walletsShowAddTile ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('wallets')}
                  className="shrink-0 w-[68px] flex flex-col items-center gap-1.5 text-center group active:scale-95 transition-transform"
                >
                  <span className="w-[54px] h-[54px] rounded-full border border-dashed border-[var(--taksa-border)] bg-surface-alt/45 text-muted group-hover:text-ink group-hover:border-[#8538FD]/60 flex items-center justify-center transition-colors">
                    <Plus size={20} weight="bold" aria-hidden="true" />
                  </span>
                  <span className="text-[11.5px] font-normal text-ink leading-tight">Tambah</span>
                  <span className="text-[10.5px] text-muted leading-none">Dompet</span>
                </button>
              ) : null}
            </div>
          </section>
        );

      case 'marketWatchlist':
        return (
          <MarketWatchlistCard
            key="marketWatchlist"
            masked={masked}
            sectionIndex={Math.min(sectionIndex, 6)}
          />
        );

      case 'activePlans':
        if (activePlansOverview.count === 0) return null;
        return (
          <section
            key="activePlans"
            aria-label="Ringkasan rencana pengeluaran aktif"
            style={enterStyle}
            className="taksa-card taksa-section-enter px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#8538FD]/14 text-primary flex items-center justify-center shrink-0">
                <ListChecks size={17} weight="duotone" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink truncate">
                  {activePlansOverview.count === 1
                    ? activePlansOverview.firstTitle
                    : `${activePlansOverview.count} Rencana Aktif`}
                </p>
                <p className="taksa-num text-[11px] text-muted truncate mt-0.5">
                  {activePlansOverview.pendingItems} pos belum dicatat · Sisa{' '}
                  <span
                    className={
                      activePlansOverview.projectedNet < 0
                        ? 'text-danger font-medium'
                        : 'text-success font-medium'
                    }
                  >
                    {formatMoney(activePlansOverview.projectedNet, currency, {
                      masked,
                      compact: true,
                      signed: activePlansOverview.projectedNet !== 0,
                    })}
                  </span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('plans')}
              className="min-h-[34px] px-2.5 rounded-[10px] text-xs font-medium text-primary hover:bg-surface-alt shrink-0"
            >
              Buka
            </button>
          </section>
        );

      case 'h1Bills':
        if (h1BillsTomorrow.length === 0) return null;
        return (
          <section
            key="h1Bills"
            aria-label="Pengingat tagihan besok H-1"
            style={enterStyle}
            className="taksa-card taksa-section-enter px-4 py-3 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-warning/15 text-warning flex items-center justify-center shrink-0">
                <Bell size={17} weight="duotone" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink truncate">
                  Pengingat H-1: {h1BillsTomorrow[0].rule.title}
                  {h1BillsTomorrow.length > 1 ? ` +${h1BillsTomorrow.length - 1} lainnya` : ''}
                </p>
                <p className="taksa-num text-[11px] text-muted truncate mt-0.5">
                  Jatuh tempo besok ·{' '}
                  {formatMoney(
                    h1BillsTomorrow.reduce((s, a) => s + a.rule.amount, 0),
                    currency,
                    { masked },
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('recurring')}
              className="min-h-[34px] px-2.5 rounded-[10px] text-xs font-medium text-primary hover:bg-surface-alt shrink-0"
            >
              Cek Rutin
            </button>
          </section>
        );

      case 'dueReminders':
        if (dueReminders.length === 0) return null;
        return (
          <section
            key="dueReminders"
            aria-label="Pengingat tagihan jatuh tempo"
            style={enterStyle}
            className="taksa-section-enter flex flex-col gap-2.5"
          >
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
        );

      case 'recentTransactions':
        return (
          <section
            key="recentTransactions"
            aria-label="Transaksi terbaru"
            style={enterStyle}
            className="taksa-section-enter flex flex-col gap-3"
          >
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
              <div className="taksa-card overflow-hidden divide-y divide-[var(--taksa-border-subtle)]">
                {recentTx.map((tx, idx) => {
                  const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : null;
                  const fromW = walletMap.get(tx.walletId);
                  const transferInfo =
                    tx.type === 'transfer'
                      ? describeTransferDisplay(tx, activeBook?.id ?? '', walletMap, bookMap)
                      : null;
                  const title =
                    transferInfo
                      ? transferInfo.title
                      : tx.note || cat?.name || 'Transaksi';

                  const amountSigned =
                    tx.type === 'income'
                      ? tx.amount
                      : tx.type === 'expense'
                        ? -tx.amount
                        : (transferInfo?.signedAmount ?? tx.amount);

                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => openQuickAdd(tx.type, tx)}
                      style={{ '--stagger-i': Math.min(idx, 6) } as CSSProperties}
                      className="taksa-stagger w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-surface-alt/45 active:bg-surface-alt/70 transition-colors duration-150"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-xl bg-[var(--taksa-well-bg)] flex items-center justify-center shrink-0">
                          <CategoryIcon
                            name={tx.type === 'transfer' ? 'ArrowLeftRight' : (cat?.icon ?? 'Tag')}
                            size={17}
                            color={tx.type === 'transfer' ? '#A67EFF' : cat?.color}
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="text-[14px] font-medium text-ink truncate leading-snug">
                            {title}
                          </p>
                          <p className="text-[11.5px] text-muted truncate mt-0.5">
                            {formatDayHeading(tx.date, todayISO)}, {tx.time}
                            {transferInfo?.isCrossBook
                              ? ` · ${transferInfo.relationLabel}${tx.note ? ` · ${tx.note}` : ''}`
                              : tx.note && cat
                                ? ` · ${cat.name}`
                                : ''}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`taksa-num text-[14px] font-semibold leading-snug ${
                            tx.type === 'income' || transferInfo?.direction === 'in'
                              ? 'text-success'
                              : tx.type === 'expense'
                                ? 'text-danger'
                                : 'text-ink'
                          }`}
                        >
                          {tx.type === 'transfer' && !transferInfo?.isCrossBook
                            ? formatMoney(tx.amount, currency, { masked })
                            : formatMoney(amountSigned, currency, { masked, signed: true })}
                        </p>
                        <p className="text-[11px] text-muted truncate max-w-[110px] mt-0.5">
                          {transferInfo?.isCrossBook ? 'Antar Buku' : (fromW?.name ?? '-')}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
    }
  };

  const renderedBlocks: ReactNode[] = [];
  let visibleRenderIndex = 0;
  for (const section of visibleSections) {
    const node = renderSection(section.id, visibleRenderIndex);
    if (node !== null) {
      renderedBlocks.push(node);
      visibleRenderIndex += 1;
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Compact top bar shown only when the main Hero Card is hidden so user can always switch books & re-edit */}
      {!heroVisible ? (
        <header
          aria-label="Navigasi ringkas Beranda"
          className="flex items-center justify-between gap-2 pt-0.5"
        >
          <button
            type="button"
            id="book-switcher"
            onClick={() => setBookSwitcherOpen(true)}
            aria-label={`Pilih buku kas aktif, saat ini ${activeBook ? `${activeBook.name} ${activeBook.currency}` : 'Pribadi'}`}
            className="taksa-circle-btn min-h-[40px] px-3.5 rounded-full text-xs font-medium text-ink inline-flex items-center gap-2 max-w-[210px]"
          >
            <TaksaMark size={15} />
            <span className="truncate">
              {activeBook ? `Buku ${activeBook.name}` : 'Buku Pribadi'}
            </span>
            <CaretDown size={13} weight="bold" aria-hidden="true" className="text-muted shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => setDashboardEditorOpen(true)}
            aria-label="Edit dashboard utama"
            className="taksa-circle-btn min-h-[40px] px-3.5 rounded-full text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:border-[#8538FD]/50 active:scale-95 transition-colors shrink-0"
          >
            <SlidersHorizontal size={15} weight="regular" aria-hidden="true" />
            <span>Edit Beranda</span>
          </button>
        </header>
      ) : null}

      {renderedBlocks.length > 0 ? (
        <>
          {renderedBlocks}

          <div className="flex justify-center pt-1 pb-2">
            <button
              type="button"
              onClick={() => setDashboardEditorOpen(true)}
              className="min-h-[40px] px-4 rounded-full bg-surface-alt/70 border border-[var(--taksa-border-subtle)] text-xs font-medium text-muted hover:text-ink hover:border-[#8538FD]/45 inline-flex items-center gap-2 active:scale-95 transition-colors"
            >
              <SlidersHorizontal size={14} weight="regular" aria-hidden="true" />
              <span>Edit Dashboard Utama</span>
            </button>
          </div>
        </>
      ) : (
        <section
          aria-label="Dashboard utama kosong"
          className="taksa-card p-6 text-center flex flex-col items-center gap-3.5 mt-4"
        >
          <span className="w-12 h-12 rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] flex items-center justify-center text-primary">
            <SlidersHorizontal size={22} weight="duotone" aria-hidden="true" />
          </span>
          <div className="flex flex-col gap-1 max-w-[280px]">
            <h1 className="text-base font-semibold text-ink">
              {visibleSections.length === 0
                ? 'Semua tampilan Beranda disembunyikan'
                : 'Bagian yang dipilih belum memiliki data'}
            </h1>
            <p className="text-xs text-muted leading-relaxed">
              Aktifkan kembali bagian yang ingin kamu tampilkan di Dashboard Utama kapan saja.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2.5 pt-1 flex-wrap">
            <button
              type="button"
              onClick={() => setDashboardEditorOpen(true)}
              className="taksa-cta-pill min-h-[44px] px-5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <SlidersHorizontal size={15} weight="bold" aria-hidden="true" />
              <span>Edit Dashboard</span>
            </button>
            <button
              type="button"
              onClick={() => void resetHomeDashboard()}
              className="min-h-[44px] px-4 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-xs font-medium text-ink inline-flex items-center gap-1.5 hover:border-[#8538FD]/50"
            >
              <ArrowCounterClockwise size={14} weight="regular" aria-hidden="true" />
              <span>Pulihkan Bawaan</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
