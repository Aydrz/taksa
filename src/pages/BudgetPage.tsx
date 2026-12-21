import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { CalendarBlank, CaretLeft, CaretRight, ListChecks, Plus, Trash } from '@phosphor-icons/react';
import {
  computeBudgetStatuses,
  computeMonthlySummary,
  computePeriodReport,
  computeSixMonthTrend,
  computeTopExpenseCategories,
  resolveBudgetCycleWindow,
} from '../data/balanceEngine';
import { DEFAULT_CATEGORY_TEMPLATES, todayIsoLocal } from '../data/defaultSeeds';
import { computePlanCashflowSummary } from '../data/planService';
import { computeSubscriptionAudit } from '../data/subscriptionAudit';
import { useAsyncAction, useKeyedAsyncAction } from '../hooks/useAsyncAction';
import { useTaksa } from '../hooks/useTaksaStore';
import type { ReportGranularity } from '../types/finance';
import {
  formatMoney,
  formatMonthLabel,
  formatNumberInput,
  parseNumberInput,
  shiftMonth,
} from '../utils/format';
import { CashflowAreaChart } from '../components/charts/CashflowAreaChart';
import { PeriodBarChart } from '../components/charts/PeriodBarChart';
import { RadialArcGauge } from '../components/charts/RadialArcGauge';
import { SegmentedProgressBar } from '../components/charts/SegmentedProgressBar';
import { WalletSourcesChart } from '../components/charts/WalletSourcesChart';
import { ActionButton, LoadingSpinner } from '../components/ui/ActionButton';
import { AnimatedMoney } from '../components/ui/AnimatedMoney';
import { BottomSheet } from '../components/ui/BottomSheet';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { TaksaSelect } from '../components/ui/TaksaSelect';

function shiftIsoDateByDays(dateISO: string, deltaDays: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function shiftIsoDateByYears(dateISO: string, deltaYears: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  const dt = new Date(Date.UTC((y || 2026) + deltaYears, (m || 1) - 1, Math.min(28, d || 1)));
  return dt.toISOString().slice(0, 10);
}

const EXPENSE_ORDER = new Map<string, number>(
  DEFAULT_CATEGORY_TEMPLATES.filter((t) => t.type === 'expense').map((t, idx) => [t.name, idx]),
);

export function BudgetPage() {
  const {
    settings,
    activeBook,
    wallets,
    categories,
    transactions,
    budgets,
    recurringRules,
    spendingPlans,
    selectedMonth,
    setSelectedMonth,
    setActiveTab,
    upsertBudget,
    deleteBudget,
    updateBook,
    openHistoryFiltered,
  } = useTaksa();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [cycleSheetOpen, setCycleSheetOpen] = useState(false);
  const [targetCategoryId, setTargetCategoryId] = useState<string>('TOTAL');
  const [limitText, setLimitText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reportGranularity, setReportGranularity] = useState<ReportGranularity>('month');
  const [reportFlow, setReportFlow] = useState<'expense' | 'income'>('expense');
  const [reportAnchorDate, setReportAnchorDate] = useState<string>(() => todayIsoLocal());
  const saveBudgetAction = useAsyncAction();
  const saveCycleAction = useAsyncAction();
  const deleteBudgetAction = useKeyedAsyncAction();

  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const bookId = activeBook?.id ?? '';
  const cycleStartDay = activeBook?.cycleStartDay ?? 1;
  const todayISO = todayIsoLocal();

  const cycleWindow = useMemo(
    () => resolveBudgetCycleWindow(selectedMonth, cycleStartDay, todayISO),
    [cycleStartDay, selectedMonth, todayISO],
  );
  const summary = useMemo(
    () => computeMonthlySummary(transactions, bookId, selectedMonth, cycleStartDay),
    [transactions, bookId, selectedMonth, cycleStartDay],
  );
  const statuses = useMemo(
    () => computeBudgetStatuses(budgets, transactions, bookId, selectedMonth, cycleStartDay),
    [budgets, transactions, bookId, selectedMonth, cycleStartDay],
  );
  const topCategories = useMemo(
    () => computeTopExpenseCategories(transactions, categories, bookId, selectedMonth, 5, cycleStartDay),
    [transactions, categories, bookId, selectedMonth, cycleStartDay],
  );
  const trend = useMemo(
    () => computeSixMonthTrend(transactions, bookId, selectedMonth, cycleStartDay),
    [transactions, bookId, selectedMonth, cycleStartDay],
  );
  const fixedCostAudit = useMemo(
    () => computeSubscriptionAudit(transactions, recurringRules, categories, bookId, todayISO),
    [bookId, categories, recurringRules, todayISO, transactions],
  );
  const activePlanSummary = useMemo(() => {
    const active = spendingPlans.filter((p) => p.status === 'active');
    const summaryCashflow = computePlanCashflowSummary(spendingPlans, true);
    return { count: active.length, projectedBalance: summaryCashflow.projectedBalance };
  }, [spendingPlans]);
  const periodReport = useMemo(() => {
    const effectiveAnchor =
      reportGranularity === 'month' ? `${selectedMonth}-${todayISO.slice(8, 10)}` : reportAnchorDate;
    return computePeriodReport(
      transactions,
      categories,
      bookId,
      reportGranularity,
      effectiveAnchor,
      reportFlow,
      cycleStartDay,
    );
  }, [bookId, categories, cycleStartDay, reportAnchorDate, reportFlow, reportGranularity, selectedMonth, todayISO, transactions]);

  const shiftReportPeriod = (dir: -1 | 1) => {
    if (reportGranularity === 'month') {
      setSelectedMonth(shiftMonth(selectedMonth, dir));
    } else if (reportGranularity === 'week') {
      setReportAnchorDate((prev) => shiftIsoDateByDays(prev, dir * 7));
    } else {
      setReportAnchorDate((prev) => shiftIsoDateByYears(prev, dir));
    }
  };

  const totalBudget = statuses.find((s) => s.budget.categoryId === null) ?? null;
  const categoryBudgets = statuses.filter((s) => s.budget.categoryId !== null);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const expenseCategories = useMemo(
    () =>
      categories
        .filter((c) => !c.isArchived && c.type === 'expense')
        .sort((a, b) => {
          const ordA = EXPENSE_ORDER.get(a.name) ?? 999;
          const ordB = EXPENSE_ORDER.get(b.name) ?? 999;
          if (ordA !== ordB) return ordA - ordB;
          return a.name.localeCompare(b.name, 'id');
        }),
    [categories],
  );

  const totalPercent = totalBudget
    ? totalBudget.percent
    : summary.income > 0
      ? Math.min(100, Math.round((summary.expense / summary.income) * 100))
      : 0;
  const totalLevel: 'safe' | 'warning' | 'exceeded' = totalBudget
    ? totalBudget.level
    : totalPercent >= 100
      ? 'exceeded'
      : totalPercent >= 80
        ? 'warning'
        : 'safe';

  const radialItems = useMemo(() => {
    const budgetedIds = new Set<string>();
    const items = categoryBudgets.slice(0, 3).map((item) => {
      const catId = item.budget.categoryId ?? '';
      budgetedIds.add(catId);
      const cat = categoryMap.get(catId);
      return {
        key: item.budget.id,
        label: cat?.name ?? 'Kategori',
        sublabel: formatMoney(item.spent, currency, { masked, compact: true }),
        percent: item.percent,
        level: item.level,
      };
    });

    if (items.length < 3) {
      for (const top of topCategories) {
        if (items.length >= 3) break;
        if (budgetedIds.has(top.categoryId)) continue;
        items.push({
          key: `top-${top.categoryId}`,
          label: top.name,
          sublabel: formatMoney(top.total, currency, { masked, compact: true }),
          percent: top.sharePercent,
          level: 'safe' as const,
        });
      }
    }
    return items;
  }, [categoryBudgets, categoryMap, currency, masked, topCategories]);

  const handleSaveBudget = async (e: FormEvent) => {
    e.preventDefault();
    if (saveBudgetAction.busy) return;
    setErrorMsg(null);
    const limitAmount = parseNumberInput(limitText);
    if (limitAmount <= 0) {
      setErrorMsg('Masukkan batas anggaran lebih dari 0.');
      return;
    }
    const saved = await saveBudgetAction.run(async () => {
      await upsertBudget({
        month: selectedMonth,
        categoryId: targetCategoryId === 'TOTAL' ? null : targetCategoryId,
        limitAmount,
      });
      return true;
    });
    if (saved) {
      setLimitText('');
      setSheetOpen(false);
    }
  };

  const savingsAngle = (summary.savingsRate / 100) * 301.6;
  const savingsStatus =
    summary.savingsRate >= 30 ? 'Sehat' : summary.savingsRate >= 10 ? 'Cukup' : 'Ketat';

  return (
    <div className="flex flex-col gap-5">
      {/* Behance Stacked Editorial Two-Tone Title + Compact Month Stepper */}
      <div className="flex items-end justify-between gap-3 pt-1">
        <h1 className="taksa-title text-[34px] text-ink">
          <span className="block">Analitik</span>
          <span className="block taksa-title-muted">Keuangan</span>
        </h1>
        <div className="flex items-center gap-2 shrink-0">
          <div className="taksa-circle-btn inline-flex items-center gap-0.5 rounded-full px-1 py-1">
            <button
              type="button"
              onClick={() => setSelectedMonth(shiftMonth(selectedMonth, -1))}
              aria-label="Bulan sebelumnya"
              className="w-8 h-8 rounded-full flex items-center justify-center text-ink hover:bg-[var(--taksa-well-bg)]"
            >
              <CaretLeft size={15} weight="bold" aria-hidden="true" />
            </button>
            <span className="text-[11px] font-medium text-ink px-1 whitespace-nowrap">
              {cycleStartDay > 1
                ? cycleWindow.shortLabel
                : `${formatMonthLabel(selectedMonth).slice(0, 3)} ${selectedMonth.slice(0, 4)}`}
            </span>
            <button
              type="button"
              onClick={() => setSelectedMonth(shiftMonth(selectedMonth, 1))}
              aria-label="Bulan berikutnya"
              className="w-8 h-8 rounded-full flex items-center justify-center text-ink hover:bg-[var(--taksa-well-bg)]"
            >
              <CaretRight size={15} weight="bold" aria-hidden="true" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setSheetOpen(true);
            }}
            aria-label="Atur anggaran bulanan"
            className="taksa-cta-pill w-10 h-10 rounded-full flex items-center justify-center shrink-0"
          >
            <Plus size={18} weight="bold" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Payday Cycle Strip */}
      <div className="flex items-center justify-between gap-2 px-1 -mt-2">
        <p className="text-xs text-muted taksa-num">
          Siklus: <span className="text-ink font-medium">{cycleWindow.label}</span>
          {cycleStartDay > 1 ? ` (mulai tgl ${cycleStartDay})` : ' (kalender)'}
        </p>
        <button
          type="button"
          onClick={() => setCycleSheetOpen(true)}
          className="min-h-[32px] px-3 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-[11px] font-medium text-ink inline-flex items-center gap-1.5 hover:border-[#8538FD]/60 transition-colors"
        >
          <CalendarBlank size={13} weight="duotone" className="text-primary" aria-hidden="true" />
          Atur Gajian
        </button>
      </div>

      {/* Card 1: Behance Financial Overview Area Sparkline + Equalizer */}
      <section
        aria-label="Tren arus kas bulanan"
        style={{ '--stagger-i': 0 } as CSSProperties}
        className="taksa-card taksa-stagger p-5"
      >
        <CashflowAreaChart
          trend={trend}
          transactions={transactions}
          selectedMonth={selectedMonth}
          currency={currency}
          masked={masked}
        />
      </section>

      {/* Card 2: Behance Spending Overview (28 slim ticks + radial micro-tick gauges) */}
      <section
        aria-label="Ringkasan pengeluaran bulan berjalan"
        style={{ '--stagger-i': 1 } as CSSProperties}
        className="taksa-card taksa-stagger p-5 flex flex-col gap-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-normal text-muted">Ringkasan Pengeluaran</p>
            <p className="taksa-num text-[30px] font-medium tracking-tight text-ink mt-1 leading-none">
              <AnimatedMoney value={summary.expense} currency={currency} masked={masked} />
            </p>
          </div>
          {totalBudget ? (
            <span
              className={`text-[11px] font-medium px-2.5 py-1 rounded-full ${
                totalBudget.level === 'exceeded'
                  ? 'bg-danger/15 text-danger'
                  : totalBudget.level === 'warning'
                    ? 'bg-warning/15 text-warning'
                    : 'bg-success/15 text-success'
              }`}
            >
              {totalBudget.level === 'exceeded'
                ? 'Melebihi Batas'
                : totalBudget.level === 'warning'
                  ? 'Mendekati Batas'
                  : 'Aman'}
            </span>
          ) : null}
        </div>

        <SegmentedProgressBar
          percent={totalPercent}
          segments={28}
          level={totalLevel}
          ariaLabel="Progres pengeluaran terhadap anggaran bulan ini"
        />

        <div className="flex items-center justify-between text-[11.5px] text-muted taksa-num">
          <span>
            {totalBudget
              ? `Batas ${formatMoney(totalBudget.budget.limitAmount, currency, { masked })}`
              : 'Belum ada batas total bulan ini'}
          </span>
          <span>
            {totalBudget
              ? `Sisa ${formatMoney(totalBudget.remaining, currency, { masked })}`
              : `${totalPercent}% dari pemasukan`}
          </span>
        </div>

        {fixedCostAudit.monthlyFixedExpense > 0 || fixedCostAudit.detectedCandidates.length > 0 ? (
          <div className="pt-3 border-t border-[var(--taksa-border-subtle)] flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <p className="text-muted">Beban tetap & langganan</p>
              <p className="taksa-num font-semibold text-ink mt-0.5">
                {formatMoney(fixedCostAudit.monthlyFixedExpense, currency, { masked })}/bln
                {fixedCostAudit.detectedCandidates.length > 0
                  ? ` (+${fixedCostAudit.detectedCandidates.length} terdeteksi)`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('recurring')}
              className="min-h-[34px] px-2.5 rounded-[10px] bg-surface-alt border border-[var(--taksa-border-subtle)] text-[11.5px] font-medium text-ink hover:border-[#8538FD]/50 shrink-0"
            >
              Audit Rutin
            </button>
          </div>
        ) : null}

        <div className="pt-3 border-t border-[var(--taksa-border-subtle)] flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <p className="text-muted">Simulasi rencana masuk & keluar</p>
            <p className="taksa-num font-semibold text-ink mt-0.5 truncate">
              {activePlanSummary.count > 0
                ? `${activePlanSummary.count} rencana aktif · Sisa ${formatMoney(activePlanSummary.projectedBalance, currency, { masked, compact: true, signed: activePlanSummary.projectedBalance !== 0 })}`
                : 'Rencanakan gaji masuk & pengeluaran terpisah dari kas'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('plans')}
            className="min-h-[34px] px-2.5 rounded-[10px] bg-surface-alt border border-[var(--taksa-border-subtle)] text-[11.5px] font-medium text-ink hover:border-[#8538FD]/50 inline-flex items-center gap-1.5 shrink-0"
          >
            <ListChecks size={13} weight="duotone" className="text-primary" aria-hidden="true" />
            <span>Rencana</span>
          </button>
        </div>

        {radialItems.length > 0 ? (
          <div
            className={`grid gap-2 pt-3.5 border-t border-[var(--taksa-border-subtle)] ${
              radialItems.length === 1
                ? 'grid-cols-1 max-w-[140px] mx-auto w-full'
                : radialItems.length === 2
                  ? 'grid-cols-2 max-w-[270px] mx-auto w-full'
                  : 'grid-cols-3'
            }`}
          >
            {radialItems.map((item) => (
              <RadialArcGauge
                key={item.key}
                percent={item.percent}
                label={item.label}
                sublabel={item.sublabel}
                level={item.level}
              />
            ))}
          </div>
        ) : null}
      </section>

      {/* Row 3: Behance Bento Pair - Payment Sources (Hatched Violet) + Orbital Savings Ring */}
      <div style={{ '--stagger-i': 2 } as CSSProperties} className="taksa-stagger grid grid-cols-2 gap-3.5">
        <section aria-label="Sumber dana dompet" className="taksa-card p-4 flex flex-col gap-2">
          <h2 className="text-[13px] font-medium text-ink">Sumber Dana</h2>
          {wallets.length > 0 ? (
            <WalletSourcesChart wallets={wallets} currency={currency} masked={masked} />
          ) : (
            <p className="text-xs text-muted py-6 text-center">Belum ada dompet</p>
          )}
        </section>

        <section aria-label="Rasio sisa kas" className="taksa-card p-4 flex flex-col justify-between gap-2">
          <h2 className="text-[13px] font-medium text-ink">Rasio Sisa</h2>
          <div className="flex items-center justify-center py-1">
            <div className="relative w-[116px] h-[116px] flex items-center justify-center">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="var(--taksa-border-subtle)"
                  strokeWidth="2.5"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="48"
                  fill="none"
                  stroke="#9C6BFF"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeDasharray={`${savingsAngle} 301.6`}
                  className="transition-[stroke-dasharray] duration-500 ease-[var(--ease-taksa)]"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="taksa-num text-[28px] font-light tracking-tight text-ink leading-none">
                  {summary.savingsRate}%
                </span>
              </div>
            </div>
          </div>
          <p className="text-[11px] text-center text-muted">
            {savingsStatus} ·{' '}
            <span className="taksa-num text-ink">
              {formatMoney(summary.net, currency, { masked, signed: true, compact: true })}
            </span>
          </p>
        </section>
      </div>

      {/* Category Budgets List */}
      <section aria-label="Daftar batas anggaran" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-medium text-ink">Batas Anggaran Aktif</h2>
        {statuses.length === 0 ? (
          <div className="taksa-card p-5 text-center flex flex-col items-center gap-2.5">
            <p className="text-sm font-medium text-ink">Belum ada anggaran ditetapkan</p>
            <p className="text-xs text-muted">
              Tetapkan batas total buku kas atau per kategori agar pengeluaran selalu terukur.
            </p>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="taksa-cta-pill min-h-[44px] px-5 rounded-full text-xs font-semibold mt-1"
            >
              Buat Anggaran Bulan Ini
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {statuses.map((item) => {
              const cat = item.budget.categoryId ? categoryMap.get(item.budget.categoryId) : null;
              const name = cat ? cat.name : 'Batas Total Buku Kas';
              return (
                <div key={item.budget.id} className="taksa-tx-card p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-full bg-[var(--taksa-well-bg)] flex items-center justify-center shrink-0">
                        <CategoryIcon name={cat?.icon ?? 'Wallet'} size={17} color={cat?.color ?? '#9C74FD'} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink truncate">{name}</p>
                        <p className="taksa-num text-xs text-muted">
                          {formatMoney(item.spent, currency, { masked })} /{' '}
                          {formatMoney(item.budget.limitAmount, currency, { masked })}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`taksa-num text-xs font-semibold ${
                          item.level === 'exceeded'
                            ? 'text-danger'
                            : item.level === 'warning'
                              ? 'text-warning'
                              : 'text-success'
                        }`}
                      >
                        {item.percent}%
                      </span>
                      <button
                        type="button"
                        disabled={deleteBudgetAction.isBusy(item.budget.id)}
                        aria-busy={deleteBudgetAction.isBusy(item.budget.id) || undefined}
                        onClick={() =>
                          void deleteBudgetAction.run(item.budget.id, () => deleteBudget(item.budget.id))
                        }
                        aria-label={`Hapus anggaran ${name}`}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-muted hover:text-danger hover:bg-danger/10 disabled:opacity-50 transition-colors"
                      >
                        {deleteBudgetAction.isBusy(item.budget.id) ? (
                          <LoadingSpinner size={15} />
                        ) : (
                          <Trash size={16} weight="duotone" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                  <SegmentedProgressBar
                    percent={item.percent}
                    segments={22}
                    level={item.level}
                    ariaLabel={`Progres anggaran ${name}`}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Flexible Period Report (Minggu / Bulan / Tahun + Category Drill-Down) */}
      <section aria-label="Laporan periode fleksibel" className="taksa-card p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h2 className="text-[15px] font-medium text-ink">Laporan Periode</h2>
            <p className="text-xs text-muted mt-0.5 taksa-num">{periodReport.periodLabel}</p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] p-1">
            {(
              [
                { id: 'expense', label: 'Keluar' },
                { id: 'income', label: 'Masuk' },
              ] as const
            ).map((opt) => {
              const active = reportFlow === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setReportFlow(opt.id)}
                  className={`min-h-[28px] px-3 rounded-full text-[11px] font-semibold transition-colors ${
                    active ? 'bg-ink text-bg' : 'text-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div
            role="group"
            aria-label="Pilih rentang laporan"
            className="inline-flex items-center gap-1 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] p-1"
          >
            {(
              [
                { id: 'week', label: 'Minggu' },
                { id: 'month', label: 'Bulan' },
                { id: 'year', label: 'Tahun' },
              ] as Array<{ id: ReportGranularity; label: string }>
            ).map((tab) => {
              const active = reportGranularity === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setReportGranularity(tab.id)}
                  className={`min-h-[30px] px-3 rounded-full text-[11px] font-semibold transition-colors ${
                    active ? 'bg-[#8538FD] text-white' : 'text-muted hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftReportPeriod(-1)}
              aria-label="Periode laporan sebelumnya"
              className="w-8 h-8 rounded-full bg-surface-alt flex items-center justify-center text-ink hover:border-[#8538FD]"
            >
              <CaretLeft size={14} weight="bold" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => shiftReportPeriod(1)}
              aria-label="Periode laporan berikutnya"
              className="w-8 h-8 rounded-full bg-surface-alt flex items-center justify-center text-ink hover:border-[#8538FD]"
            >
              <CaretRight size={14} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-2.5 min-w-0">
            <p className="text-[10.5px] text-muted">Rata-rata/hari</p>
            <p className="taksa-num text-xs font-semibold text-ink truncate mt-0.5">
              {formatMoney(periodReport.avgPerDay, currency, { masked, compact: true })}
            </p>
          </div>
          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-2.5 min-w-0">
            <p className="text-[10.5px] text-muted">Terbesar</p>
            <p className="taksa-num text-xs font-semibold text-ink truncate mt-0.5">
              {periodReport.maxTx
                ? formatMoney(periodReport.maxTx.amount, currency, { masked, compact: true })
                : '-'}
            </p>
          </div>
          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] p-2.5 min-w-0">
            <p className="text-[10.5px] text-muted">Terbanyak</p>
            <p className="text-xs font-semibold text-ink truncate mt-0.5">
              {periodReport.topCategory?.name ?? '-'}
            </p>
          </div>
        </div>

        <PeriodBarChart
          bars={periodReport.bars}
          avgPerDay={periodReport.avgPerDay}
          flowType={reportFlow}
          currency={currency}
          masked={masked}
        />

        {periodReport.categories.length > 0 ? (
          <div className="flex flex-col gap-2 pt-2 border-t border-[var(--taksa-border-subtle)]">
            <p className="text-[11px] text-muted">Ketuk kategori untuk lihat riwayat transaksinya</p>
            {periodReport.categories.slice(0, 5).map((cat) => (
              <button
                key={cat.categoryId}
                type="button"
                onClick={() =>
                  openHistoryFiltered({
                    type: reportFlow,
                    categoryId: cat.categoryId === 'uncategorized' ? 'all' : cat.categoryId,
                    startDate: periodReport.startDate,
                    endDate: periodReport.endDate,
                    label: `${cat.name} · ${periodReport.periodLabel}`,
                  })
                }
                className="w-full rounded-xl bg-surface-alt/70 hover:bg-surface-alt px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <CategoryIcon name={cat.icon} size={15} color={cat.color} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-ink truncate">{cat.name}</span>
                      <span className="taksa-num font-semibold text-ink shrink-0">
                        {formatMoney(cat.total, currency, { masked, compact: true })}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-surface mt-1.5 overflow-hidden">
                      <div
                        style={{ width: `${Math.max(4, cat.sharePercent)}%` }}
                        className={`h-full rounded-full ${
                          reportFlow === 'income' ? 'bg-success' : 'bg-[#8538FD]'
                        }`}
                      />
                    </div>
                  </div>
                </div>
                <span className="taksa-num text-[11px] text-muted shrink-0 w-9 text-right">
                  {cat.sharePercent}%
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </section>

      {/* Top 5 Expense Categories (Clickable Drill-Down) */}
      <section aria-label="Top 5 pengeluaran" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-medium text-ink">Top 5 Pengeluaran</h2>
        {topCategories.length === 0 ? (
          <div className="taksa-card p-5 text-center text-xs text-muted">
            Belum ada pengeluaran tercatat pada {cycleWindow.label}.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {topCategories.map((cat) => (
              <button
                key={cat.categoryId}
                type="button"
                onClick={() =>
                  openHistoryFiltered({
                    type: 'expense',
                    categoryId: cat.categoryId === 'uncategorized' ? 'all' : cat.categoryId,
                    startDate: cycleWindow.startDate,
                    endDate: cycleWindow.endDate,
                    label: `${cat.name} · ${cycleWindow.label}`,
                  })
                }
                className="taksa-tx-card w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:border-[#8538FD]/40 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-full bg-[var(--taksa-well-bg)] flex items-center justify-center shrink-0">
                    <CategoryIcon name={cat.icon} size={17} color={cat.color} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{cat.name}</p>
                    <p className="taksa-num text-xs text-muted">{cat.sharePercent}% dari total keluar</p>
                  </div>
                </div>
                <p className="taksa-num text-sm font-semibold text-ink shrink-0">
                  {formatMoney(cat.total, currency, { masked })}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        busy={saveBudgetAction.busy}
        title="Atur Anggaran Bulanan"
      >
        <form onSubmit={(e) => void handleSaveBudget(e)} className="flex flex-col gap-4">
          <div>
            <label htmlFor="budget-target" className="block text-xs text-muted mb-1">
              Target Anggaran
            </label>
            <TaksaSelect
              id="budget-target"
              label="Target Anggaran"
              sheetTitle="Pilih Target Anggaran"
              value={targetCategoryId}
              onChange={setTargetCategoryId}
              options={[
                {
                  value: 'TOTAL',
                  label: `Total Buku Kas (${activeBook?.name ?? 'Pribadi'})`,
                  description: 'Batas pengeluaran keseluruhan dalam satu bulan',
                },
                ...expenseCategories.map((c) => ({
                  value: c.id,
                  label: c.name,
                  description: 'Anggaran kategori pengeluaran',
                  icon: <CategoryIcon name={c.icon} size={16} color={c.color} />,
                })),
              ]}
            />
          </div>
          <div>
            <label htmlFor="budget-limit" className="block text-xs text-muted mb-1">
              Batas Maksimal ({currency})
            </label>
            <input
              id="budget-limit"
              type="text"
              inputMode="numeric"
              value={limitText}
              onChange={(e) => setLimitText(formatNumberInput(e.target.value))}
              placeholder="1.500.000"
              className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-lg font-semibold taksa-num text-ink"
            />
          </div>
          {errorMsg ? (
            <p role="alert" className="text-xs text-danger">
              {errorMsg}
            </p>
          ) : null}
          <ActionButton
            type="submit"
            loading={saveBudgetAction.busy}
            loadingLabel="Menyimpan anggaran..."
            className="w-full min-h-[50px] text-sm"
          >
            Simpan Anggaran
          </ActionButton>
        </form>
      </BottomSheet>
      <BottomSheet
        open={cycleSheetOpen}
        onClose={() => setCycleSheetOpen(false)}
        busy={saveCycleAction.busy}
        title="Tanggal Mulai Siklus Gajian"
        subtitle={activeBook ? `Buku ${activeBook.name}` : undefined}
      >
        <div className="flex flex-col gap-4">
          <p className="text-xs text-muted leading-relaxed">
            Pilih tanggal mulai periode anggaran agar jatah harian dan laporan mengikuti jadwal gajian ke gajian.
          </p>
          <div className="grid grid-cols-4 gap-2">
            {[1, 10, 25, 28].map((day) => {
              const active = cycleStartDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  disabled={saveCycleAction.busy}
                  aria-pressed={active}
                  onClick={() => {
                    if (!activeBook) return;
                    void saveCycleAction.run(async () => {
                      await updateBook(activeBook.id, { cycleStartDay: day });
                      setCycleSheetOpen(false);
                    });
                  }}
                  className={`min-h-[44px] rounded-xl text-xs font-semibold taksa-num border transition-colors ${
                    active
                      ? 'taksa-cta-pill border-transparent'
                      : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-ink hover:border-[#8538FD]'
                  }`}
                >
                  {day === 1 ? 'Tgl 1' : `Tgl ${day}`}
                </button>
              );
            })}
          </div>
          <div>
            <label htmlFor="cycle-start-select" className="block text-xs text-muted mb-1">
              Atau pilih tanggal lain (1 sampai 28)
            </label>
            <TaksaSelect
              id="cycle-start-select"
              label="Tanggal mulai siklus"
              sheetTitle="Pilih Tanggal Gajian"
              value={String(cycleStartDay)}
              disabled={saveCycleAction.busy}
              onChange={(val) => {
                if (!activeBook) return;
                void saveCycleAction.run(async () => {
                  await updateBook(activeBook.id, { cycleStartDay: Number(val) || 1 });
                  setCycleSheetOpen(false);
                });
              }}
              options={Array.from({ length: 28 }, (_, idx) => {
                const d = idx + 1;
                return {
                  value: String(d),
                  label: d === 1 ? 'Tanggal 1 (Bulan Kalender)' : `Tanggal ${d} setiap bulan`,
                  description:
                    d === 1
                      ? 'Periode standar tgl 1 s.d. akhir bulan'
                      : `Periode tgl ${d} bulan lalu s.d. tgl ${d - 1} bulan ini`,
                };
              })}
            />
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
