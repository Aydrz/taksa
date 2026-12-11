import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { CaretLeft, CaretRight, Plus, Trash } from '@phosphor-icons/react';
import {
  computeBudgetStatuses,
  computeMonthlySummary,
  computeSixMonthTrend,
  computeTopExpenseCategories,
} from '../data/balanceEngine';
import { DEFAULT_CATEGORY_TEMPLATES } from '../data/defaultSeeds';
import { useAsyncAction, useKeyedAsyncAction } from '../hooks/useAsyncAction';
import { useTaksa } from '../hooks/useTaksaStore';
import {
  formatMoney,
  formatMonthLabel,
  formatNumberInput,
  parseNumberInput,
  shiftMonth,
} from '../utils/format';
import { CashflowAreaChart } from '../components/charts/CashflowAreaChart';
import { RadialArcGauge } from '../components/charts/RadialArcGauge';
import { SegmentedProgressBar } from '../components/charts/SegmentedProgressBar';
import { WalletSourcesChart } from '../components/charts/WalletSourcesChart';
import { ActionButton, LoadingSpinner } from '../components/ui/ActionButton';
import { AnimatedMoney } from '../components/ui/AnimatedMoney';
import { BottomSheet } from '../components/ui/BottomSheet';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { TaksaSelect } from '../components/ui/TaksaSelect';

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
    selectedMonth,
    setSelectedMonth,
    upsertBudget,
    deleteBudget,
  } = useTaksa();

  const [sheetOpen, setSheetOpen] = useState(false);
  const [targetCategoryId, setTargetCategoryId] = useState<string>('TOTAL');
  const [limitText, setLimitText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const saveBudgetAction = useAsyncAction();
  const deleteBudgetAction = useKeyedAsyncAction();

  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const bookId = activeBook?.id ?? '';

  const summary = useMemo(
    () => computeMonthlySummary(transactions, bookId, selectedMonth),
    [transactions, bookId, selectedMonth],
  );
  const statuses = useMemo(
    () => computeBudgetStatuses(budgets, transactions, bookId, selectedMonth),
    [budgets, transactions, bookId, selectedMonth],
  );
  const topCategories = useMemo(
    () => computeTopExpenseCategories(transactions, categories, bookId, selectedMonth, 5),
    [transactions, categories, bookId, selectedMonth],
  );
  const trend = useMemo(
    () => computeSixMonthTrend(transactions, bookId, selectedMonth),
    [transactions, bookId, selectedMonth],
  );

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
              {formatMonthLabel(selectedMonth).slice(0, 3)} {selectedMonth.slice(0, 4)}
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

      {/* Top 5 Expense Categories */}
      <section aria-label="Top 5 pengeluaran" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-medium text-ink">Top 5 Pengeluaran</h2>
        {topCategories.length === 0 ? (
          <div className="taksa-card p-5 text-center text-xs text-muted">
            Belum ada pengeluaran tercatat pada {formatMonthLabel(selectedMonth)}.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {topCategories.map((cat) => (
              <div key={cat.categoryId} className="taksa-tx-card px-4 py-3 flex items-center justify-between gap-3">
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
              </div>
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
    </div>
  );
}
