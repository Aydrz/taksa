import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import {
  ArrowCounterClockwise,
  ArrowDown,
  ArrowUp,
  CalendarBlank,
  Check,
  CheckCircle,
  ListChecks,
  PencilSimple,
  Plus,
  Repeat,
  Trash,
} from '@phosphor-icons/react';
import { currentTimeLocal, DEFAULT_CATEGORY_TEMPLATES, todayIsoLocal } from '../data/defaultSeeds';
import {
  computePlanCashflowSummary,
  computePlanMetrics,
  parsePlanQuickLines,
} from '../data/planService';
import { useAsyncAction, useKeyedAsyncAction } from '../hooks/useAsyncAction';
import { useTaksa } from '../hooks/useTaksaStore';
import type { PlanItemKind, PlanPriority, SpendingPlan, SpendingPlanItem } from '../types/finance';
import {
  formatMoney,
  formatNumberInput,
  formatShortDate,
  parseNumberInput,
} from '../utils/format';
import { SegmentedProgressBar } from '../components/charts/SegmentedProgressBar';
import { ActionButton, LoadingSpinner } from '../components/ui/ActionButton';
import { AnimatedMoney } from '../components/ui/AnimatedMoney';
import { BottomSheet } from '../components/ui/BottomSheet';
import { CategoryIcon } from '../components/ui/CategoryIcon';
import { TaksaSelect } from '../components/ui/TaksaSelect';
import { WalletAvatar } from '../components/wallet/WalletAvatar';

const PRIORITY_META: Record<
  PlanPriority,
  { label: string; rank: number; chipClass: string }
> = {
  must: {
    label: 'Wajib',
    rank: 0,
    chipClass: 'bg-danger/12 text-danger',
  },
  important: {
    label: 'Penting',
    rank: 1,
    chipClass: 'bg-[#8538FD]/14 text-primary',
  },
  optional: {
    label: 'Opsional',
    rank: 2,
    chipClass: 'bg-surface-alt text-muted',
  },
};

const PRIORITY_OPTIONS: Array<{ id: PlanPriority; label: string }> = [
  { id: 'must', label: 'Wajib' },
  { id: 'important', label: 'Penting' },
  { id: 'optional', label: 'Opsional' },
];

const EXPENSE_ORDER = new Map<string, number>(
  DEFAULT_CATEGORY_TEMPLATES.filter((t) => t.type === 'expense').map((t, idx) => [t.name, idx]),
);

const INCOME_ORDER = new Map<string, number>(
  DEFAULT_CATEGORY_TEMPLATES.filter((t) => t.type === 'income').map((t, idx) => [t.name, idx]),
);

function sortSectionItems(items: SpendingPlanItem[]): SpendingPlanItem[] {
  return [...items].sort((a, b) => {
    if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
    return PRIORITY_META[a.priority].rank - PRIORITY_META[b.priority].rank;
  });
}

export function PlansPage() {
  const {
    settings,
    activeBook,
    wallets,
    categories,
    transactions,
    recurringRules,
    spendingPlans,
    createSpendingPlan,
    updateSpendingPlan,
    deleteSpendingPlan,
    addSpendingPlanItems,
    updateSpendingPlanItem,
    deleteSpendingPlanItem,
    executeSpendingPlanItem,
    reopenSpendingPlanItem,
  } = useTaksa();

  const [statusTab, setStatusTab] = useState<'active' | 'completed'>('active');
  const [includeOptional, setIncludeOptional] = useState(true);

  // Create / Edit Plan Sheet
  const [planSheetOpen, setPlanSheetOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planTitle, setPlanTitle] = useState('');
  const [planTargetDate, setPlanTargetDate] = useState('');
  const [planNote, setPlanNote] = useState('');
  const [planBulkText, setPlanBulkText] = useState('');
  const [planError, setPlanError] = useState<string | null>(null);

  // Add / Edit Item Sheet (Manual / Ketik Cepat / Dari Rutin)
  const [itemSheetOpen, setItemSheetOpen] = useState(false);
  const [itemPlanId, setItemPlanId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemEntryMode, setItemEntryMode] = useState<'manual' | 'bulk' | 'recurring'>('manual');
  const [itemKind, setItemKind] = useState<PlanItemKind>('expense');
  const [itemName, setItemName] = useState('');
  const [itemEstimate, setItemEstimate] = useState('');
  const [itemPriority, setItemPriority] = useState<PlanPriority>('must');
  const [itemWalletId, setItemWalletId] = useState<string>('');
  const [itemCategoryId, setItemCategoryId] = useState<string>('');
  const [itemBulkText, setItemBulkText] = useState('');
  const [itemBulkKindMode, setItemBulkKindMode] = useState<'auto' | PlanItemKind>('auto');
  const [selectedRecurringIds, setSelectedRecurringIds] = useState<string[]>([]);
  const [itemError, setItemError] = useState<string | null>(null);

  // Execute Item Sheet ("Catat ke Transaksi Nyata")
  const [execTarget, setExecTarget] = useState<{
    planId: string;
    item: SpendingPlanItem;
  } | null>(null);
  const [execAmount, setExecAmount] = useState('');
  const [execWalletId, setExecWalletId] = useState('');
  const [execCategoryId, setExecCategoryId] = useState('');
  const [execDate, setExecDate] = useState('');
  const [execNote, setExecNote] = useState('');
  const [execError, setExecError] = useState<string | null>(null);

  // Delete Plan Confirmation Sheet
  const [deletingPlan, setDeletingPlan] = useState<SpendingPlan | null>(null);

  const savePlanAction = useAsyncAction();
  const deletePlanAction = useAsyncAction();
  const saveItemAction = useAsyncAction();
  const deleteItemAction = useAsyncAction();
  const execItemAction = useAsyncAction();
  const reopenAction = useKeyedAsyncAction();

  const masked = Boolean(settings?.privacyBlur);
  const currency = activeBook?.currency ?? 'IDR';
  const todayISO = todayIsoLocal();

  const cashflowSummary = useMemo(
    () => computePlanCashflowSummary(spendingPlans, includeOptional),
    [includeOptional, spendingPlans],
  );

  const activePlans = useMemo(
    () => spendingPlans.filter((p) => p.status === 'active'),
    [spendingPlans],
  );
  const completedPlans = useMemo(
    () => spendingPlans.filter((p) => p.status !== 'active'),
    [spendingPlans],
  );
  const visiblePlans = statusTab === 'active' ? activePlans : completedPlans;

  const activeRecurringRules = useMemo(
    () => recurringRules.filter((r) => r.isActive),
    [recurringRules],
  );

  const walletMap = useMemo(() => new Map(wallets.map((w) => [w.id, w])), [wallets]);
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

  const incomeCategories = useMemo(
    () =>
      categories
        .filter((c) => !c.isArchived && c.type === 'income')
        .sort((a, b) => {
          const ordA = INCOME_ORDER.get(a.name) ?? 999;
          const ordB = INCOME_ORDER.get(b.name) ?? 999;
          if (ordA !== ordB) return ordA - ordB;
          return a.name.localeCompare(b.name, 'id');
        }),
    [categories],
  );

  const planBulkPreview = useMemo(() => {
    const trimmed = planBulkText.trim();
    if (!trimmed || !activeBook || wallets.length === 0) return [];
    return parsePlanQuickLines(
      trimmed,
      {
        bookId: activeBook.id,
        wallets,
        categories,
        transactions,
        defaultDate: todayISO,
        defaultTime: currentTimeLocal(),
        source: 'chat',
      },
      'auto',
      'must',
    );
  }, [activeBook, categories, planBulkText, todayISO, transactions, wallets]);

  const itemBulkPreview = useMemo(() => {
    const trimmed = itemBulkText.trim();
    if (!trimmed || !activeBook || wallets.length === 0) return [];
    return parsePlanQuickLines(
      trimmed,
      {
        bookId: activeBook.id,
        wallets,
        categories,
        transactions,
        defaultDate: todayISO,
        defaultTime: currentTimeLocal(),
        source: 'chat',
      },
      itemBulkKindMode,
      itemPriority,
    );
  }, [activeBook, categories, itemBulkKindMode, itemBulkText, itemPriority, todayISO, transactions, wallets]);

  const walletSelectOptions = useMemo(
    () => [
      { value: '', label: 'Pilih nanti saat dicatat', description: 'Bebas pilih dompet saat eksekusi' },
      ...wallets.map((w) => ({
        value: w.id,
        label: w.name,
        description: formatMoney(w.currentBalance, currency, { masked }),
        icon: <WalletAvatar wallet={w} size="sm" />,
      })),
    ],
    [currency, masked, wallets],
  );

  const requiredWalletSelectOptions = useMemo(
    () =>
      wallets.map((w) => ({
        value: w.id,
        label: w.name,
        description: formatMoney(w.currentBalance, currency, { masked }),
        icon: <WalletAvatar wallet={w} size="sm" />,
      })),
    [currency, masked, wallets],
  );

  const buildCategoryOptions = (kind: PlanItemKind) => {
    const list = kind === 'income' ? incomeCategories : expenseCategories;
    return [
      { value: '', label: 'Tanpa kategori khusus', description: 'Bisa diatur ulang saat catat' },
      ...list.map((c) => ({
        value: c.id,
        label: c.name,
        description: kind === 'income' ? 'Kategori pemasukan' : 'Kategori pengeluaran',
        icon: <CategoryIcon name={c.icon} size={16} color={c.color} />,
      })),
    ];
  };

  const itemCategoryOptions = useMemo(
    () => buildCategoryOptions(itemKind),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [itemKind, incomeCategories, expenseCategories],
  );

  const execCategoryOptions = useMemo(
    () => buildCategoryOptions(execTarget?.item.kind ?? 'expense'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [execTarget?.item.kind, incomeCategories, expenseCategories],
  );

  const openNewPlan = () => {
    setEditingPlanId(null);
    setPlanTitle('');
    setPlanTargetDate('');
    setPlanNote('');
    setPlanBulkText('');
    setPlanError(null);
    setPlanSheetOpen(true);
  };

  const openEditPlan = (plan: SpendingPlan) => {
    setEditingPlanId(plan.id);
    setPlanTitle(plan.title);
    setPlanTargetDate(plan.targetDate ?? '');
    setPlanNote(plan.note);
    setPlanBulkText('');
    setPlanError(null);
    setPlanSheetOpen(true);
  };

  const handleSavePlan = async (e: FormEvent) => {
    e.preventDefault();
    if (savePlanAction.busy) return;
    const title = planTitle.trim();
    if (!title) {
      setPlanError('Nama rencana wajib diisi.');
      return;
    }
    setPlanError(null);
    const saved = await savePlanAction.run(async () => {
      if (editingPlanId) {
        await updateSpendingPlan(editingPlanId, {
          title,
          targetDate: planTargetDate || null,
          note: planNote.trim(),
        });
      } else {
        const bulkItems = planBulkPreview.map((item) => ({
          kind: item.kind,
          name: item.name,
          estimatedAmount: item.estimatedAmount,
          priority: item.priority,
          categoryId: item.categoryId,
          walletId: item.walletId,
        }));
        await createSpendingPlan({
          title,
          targetDate: planTargetDate || null,
          note: planNote.trim(),
          items: bulkItems,
        });
      }
      return true;
    });
    if (saved) {
      setPlanSheetOpen(false);
      setStatusTab('active');
    }
  };

  const openAddItemSheet = (planId: string, defaultKind: PlanItemKind = 'expense') => {
    setItemPlanId(planId);
    setEditingItemId(null);
    setItemEntryMode('manual');
    setItemKind(defaultKind);
    setItemName('');
    setItemEstimate('');
    setItemPriority('must');
    setItemWalletId('');
    setItemCategoryId('');
    setItemBulkText('');
    setItemBulkKindMode('auto');
    setSelectedRecurringIds(activeRecurringRules.map((r) => r.id));
    setItemError(null);
    setItemSheetOpen(true);
  };

  const openEditItemSheet = (planId: string, item: SpendingPlanItem) => {
    setItemPlanId(planId);
    setEditingItemId(item.id);
    setItemEntryMode('manual');
    setItemKind(item.kind === 'income' ? 'income' : 'expense');
    setItemName(item.name);
    setItemEstimate(formatNumberInput(String(item.estimatedAmount)));
    setItemPriority(item.priority);
    setItemWalletId(item.walletId && walletMap.has(item.walletId) ? item.walletId : '');
    setItemCategoryId(item.categoryId && categoryMap.has(item.categoryId) ? item.categoryId : '');
    setItemBulkText('');
    setItemError(null);
    setItemSheetOpen(true);
  };

  const handleToggleRecurringId = (id: string) => {
    setSelectedRecurringIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSaveItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!itemPlanId || saveItemAction.busy) return;
    setItemError(null);

    if (!editingItemId && itemEntryMode === 'bulk') {
      if (itemBulkPreview.length === 0) {
        setItemError('Nominal belum terbaca. Contoh: gaji 5jt, freelance 1,5jt, kos 800rb');
        return;
      }
      const saved = await saveItemAction.run(async () => {
        await addSpendingPlanItems(
          itemPlanId,
          itemBulkPreview.map((entry) => ({
            kind: entry.kind,
            name: entry.name,
            estimatedAmount: entry.estimatedAmount,
            priority: entry.priority,
            categoryId: entry.categoryId,
            walletId: entry.walletId,
          })),
        );
        return true;
      });
      if (saved) setItemSheetOpen(false);
      return;
    }

    if (!editingItemId && itemEntryMode === 'recurring') {
      const picked = activeRecurringRules.filter((r) => selectedRecurringIds.includes(r.id));
      if (picked.length === 0) {
        setItemError('Pilih minimal satu jadwal rutin untuk dimasukkan ke rencana.');
        return;
      }
      const saved = await saveItemAction.run(async () => {
        await addSpendingPlanItems(
          itemPlanId,
          picked.map((rule) => ({
            kind: rule.type,
            name: rule.title,
            estimatedAmount: rule.amount,
            priority: 'must' as PlanPriority,
            walletId: walletMap.has(rule.walletId) ? rule.walletId : null,
            categoryId: rule.categoryId,
          })),
        );
        return true;
      });
      if (saved) setItemSheetOpen(false);
      return;
    }

    const name = itemName.trim();
    const estimatedAmount = parseNumberInput(itemEstimate);
    if (!name) {
      setItemError(itemKind === 'income' ? 'Nama pos pemasukan wajib diisi.' : 'Nama pos pengeluaran wajib diisi.');
      return;
    }
    if (estimatedAmount <= 0) {
      setItemError('Masukkan estimasi nominal lebih dari 0.');
      return;
    }

    const saved = await saveItemAction.run(async () => {
      if (editingItemId) {
        await updateSpendingPlanItem(itemPlanId, editingItemId, {
          kind: itemKind,
          name,
          estimatedAmount,
          priority: itemKind === 'income' ? 'must' : itemPriority,
          walletId: itemWalletId || null,
          categoryId: itemCategoryId || null,
        });
      } else {
        await addSpendingPlanItems(itemPlanId, [
          {
            kind: itemKind,
            name,
            estimatedAmount,
            priority: itemKind === 'income' ? 'must' : itemPriority,
            walletId: itemWalletId || null,
            categoryId: itemCategoryId || null,
          },
        ]);
      }
      return true;
    });
    if (saved) setItemSheetOpen(false);
  };

  const handleDeleteCurrentItem = async () => {
    if (!itemPlanId || !editingItemId || deleteItemAction.busy) return;
    const deleted = await deleteItemAction.run(async () => {
      await deleteSpendingPlanItem(itemPlanId, editingItemId);
      return true;
    });
    if (deleted) setItemSheetOpen(false);
  };

  const openExecuteSheet = (planId: string, item: SpendingPlanItem) => {
    const kind: PlanItemKind = item.kind === 'income' ? 'income' : 'expense';
    const preferredWallet =
      item.walletId && walletMap.has(item.walletId)
        ? item.walletId
        : wallets.find((w) => w.type !== 'investment')?.id ?? wallets[0]?.id ?? '';
    const catList = kind === 'income' ? incomeCategories : expenseCategories;
    const existingCat = item.categoryId ? categoryMap.get(item.categoryId) : null;
    const preferredCategory =
      existingCat && existingCat.type === kind ? existingCat.id : catList[0]?.id ?? '';

    setExecTarget({ planId, item: { ...item, kind } });
    setExecAmount(formatNumberInput(String(item.estimatedAmount)));
    setExecWalletId(preferredWallet);
    setExecCategoryId(preferredCategory);
    setExecDate(todayIsoLocal());
    setExecNote(item.name);
    setExecError(null);
  };

  const handleConfirmExecute = async (e: FormEvent) => {
    e.preventDefault();
    if (!execTarget || execItemAction.busy) return;
    const actualAmount = parseNumberInput(execAmount);
    if (actualAmount <= 0) {
      setExecError('Nominal aktual harus lebih dari 0.');
      return;
    }
    if (!execWalletId) {
      setExecError(
        execTarget.item.kind === 'income'
          ? 'Pilih dompet tujuan terlebih dahulu.'
          : 'Pilih dompet sumber terlebih dahulu.',
      );
      return;
    }
    setExecError(null);

    const saved = await execItemAction.run(async () => {
      await executeSpendingPlanItem({
        planId: execTarget.planId,
        itemId: execTarget.item.id,
        kind: execTarget.item.kind,
        actualAmount,
        walletId: execWalletId,
        categoryId: execCategoryId || null,
        date: execDate || todayIsoLocal(),
        time: currentTimeLocal(),
        note: execNote.trim() || execTarget.item.name,
      });
      return true;
    });
    if (saved) setExecTarget(null);
  };

  const handleConfirmDeletePlan = async () => {
    if (!deletingPlan || deletePlanAction.busy) return;
    const deleted = await deletePlanAction.run(async () => {
      await deleteSpendingPlan(deletingPlan.id);
      return true;
    });
    if (deleted) setDeletingPlan(null);
  };

  const execIsIncome = execTarget?.item.kind === 'income';
  const execParsedAmount = parseNumberInput(execAmount);
  const execDelta = execTarget ? execParsedAmount - execTarget.item.estimatedAmount : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-end justify-between gap-3 pt-1">
        <h1 className="taksa-title text-[34px] text-ink">
          <span className="block">Rencana</span>
          <span className="block taksa-title-muted">Arus Kas</span>
        </h1>
        <button
          type="button"
          onClick={() => openNewPlan()}
          className="taksa-cta-pill min-h-[42px] px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
        >
          <Plus size={15} weight="bold" aria-hidden="true" />
          <span>Rencana</span>
        </button>
      </div>

      {/* Pure Plan Cashflow Simulation Hero Card (Never touches existing wallet balances) */}
      <section
        aria-label="Ringkasan simulasi rencana arus kas"
        style={{ '--section-i': 0 } as CSSProperties}
        className="taksa-card taksa-section-enter p-5 flex flex-col gap-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-normal text-muted">
              Sisa Simulasi Rencana Aktif
            </p>
            <p
              className={`taksa-num text-[32px] font-semibold tracking-[-0.03em] leading-none mt-1.5 ${
                cashflowSummary.status === 'deficit' ? 'text-danger' : 'text-ink'
              }`}
            >
              <AnimatedMoney value={cashflowSummary.projectedBalance} currency={currency} masked={masked} />
            </p>
          </div>
          <span
            className={`shrink-0 text-[11px] font-semibold px-2.5 py-1 rounded-full taksa-num ${
              cashflowSummary.status === 'deficit'
                ? 'bg-danger/14 text-danger'
                : cashflowSummary.status === 'surplus'
                  ? 'bg-success/14 text-success'
                  : 'bg-surface-alt text-muted'
            }`}
          >
            {cashflowSummary.status === 'deficit'
              ? `Kurang ${formatMoney(cashflowSummary.shortfall, currency, { masked, compact: true })}`
              : cashflowSummary.status === 'surplus'
                ? 'Surplus'
                : 'Pas'}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-2.5 py-2.5 min-w-0">
            <p className="text-[10.5px] text-muted truncate">Total Masuk</p>
            <p className="taksa-num text-xs font-semibold text-success truncate mt-0.5">
              {formatMoney(cashflowSummary.plannedIncomeTotal, currency, {
                masked,
                compact: true,
                signed: cashflowSummary.plannedIncomeTotal > 0,
              })}
            </p>
          </div>
          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-2.5 py-2.5 min-w-0">
            <p className="text-[10.5px] text-muted truncate">Total Keluar</p>
            <p className="taksa-num text-xs font-semibold text-danger truncate mt-0.5">
              {cashflowSummary.plannedExpenseIncluded > 0
                ? formatMoney(-cashflowSummary.plannedExpenseIncluded, currency, { masked, compact: true })
                : formatMoney(0, currency, { masked })}
            </p>
          </div>
          <div className="rounded-2xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-2.5 py-2.5 min-w-0">
            <p className="text-[10.5px] text-muted truncate">Tercatat</p>
            <p className="taksa-num text-xs font-semibold text-ink truncate mt-0.5">
              {formatMoney(cashflowSummary.actualNetBalance, currency, {
                masked,
                compact: true,
                signed: cashflowSummary.actualNetBalance !== 0,
              })}
            </p>
          </div>
        </div>

        {/* Optional Expense Toggle */}
        <div className="pt-3 border-t border-[var(--taksa-border-subtle)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-ink">Hitung pos keluar Opsional</p>
            <p className="text-[11px] text-muted leading-snug mt-0.5 taksa-num">
              {cashflowSummary.plannedExpenseOptional > 0
                ? `${formatMoney(cashflowSummary.plannedExpenseOptional, currency, { masked })} pos opsional di rencana`
                : 'Murni simulasi rencana, terpisah dari saldo dompet'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={includeOptional}
            aria-label="Hitung pos keluar Opsional dalam simulasi rencana"
            onClick={() => setIncludeOptional((prev) => !prev)}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
              includeOptional ? 'bg-[#8538FD]' : 'bg-surface-alt border border-[var(--taksa-border)]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                includeOptional ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Active / Completed Tabs */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filter status rencana"
          className="inline-flex items-center gap-1 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] p-1 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={statusTab === 'active'}
            onClick={() => setStatusTab('active')}
            className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors taksa-num ${
              statusTab === 'active' ? 'bg-[#8538FD] text-white' : 'text-muted hover:text-ink'
            }`}
          >
            Aktif ({activePlans.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={statusTab === 'completed'}
            onClick={() => setStatusTab('completed')}
            className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors taksa-num ${
              statusTab === 'completed' ? 'bg-[#8538FD] text-white' : 'text-muted hover:text-ink'
            }`}
          >
            Selesai ({completedPlans.length})
          </button>
        </div>

        <span className="text-[11px] text-muted text-right leading-tight">
          Terpisah dari kas
        </span>
      </div>

      {/* Plans List or Empty State */}
      {visiblePlans.length === 0 ? (
        <section
          aria-label="Daftar rencana kosong"
          className="taksa-card p-5 flex flex-col items-center text-center gap-3.5"
        >
          <span className="w-12 h-12 rounded-2xl bg-[var(--taksa-well-bg)] flex items-center justify-center text-primary">
            <ListChecks size={24} weight="duotone" aria-hidden="true" />
          </span>
          <div className="max-w-[300px]">
            <p className="text-sm font-semibold text-ink">
              {statusTab === 'active'
                ? 'Belum ada rencana arus kas aktif'
                : 'Belum ada rencana yang selesai'}
            </p>
            <p className="text-xs text-muted mt-1 leading-relaxed">
              {statusTab === 'active'
                ? 'Susun rencana pemasukan (gaji, proyek) dan rincian pengeluaran satu per satu tanpa mengganggu saldo kas.'
                : 'Rencana akan otomatis berpindah ke sini saat seluruh pos masuk dan keluar sudah dicatat.'}
            </p>
          </div>

          {statusTab === 'active' ? (
            <button
              type="button"
              onClick={() => openNewPlan()}
              className="taksa-cta-pill min-h-[44px] px-5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus size={15} weight="bold" aria-hidden="true" />
              Buat Rencana Baru
            </button>
          ) : null}
        </section>
      ) : (
        <div className="flex flex-col gap-4">
          {visiblePlans.map((plan, idx) => {
            const metrics = computePlanMetrics(plan, includeOptional);
            const incomeItems = sortSectionItems(plan.items.filter((i) => i.kind === 'income'));
            const expenseItems = sortSectionItems(plan.items.filter((i) => i.kind !== 'income'));

            return (
              <article
                key={plan.id}
                style={{ '--stagger-i': Math.min(idx, 6) } as CSSProperties}
                className="taksa-card taksa-stagger p-4 flex flex-col gap-3.5"
              >
                {/* Plan Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-[15.5px] font-semibold text-ink leading-snug truncate">
                        {plan.title}
                      </h2>
                      {plan.targetDate ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-[10.5px] text-muted taksa-num shrink-0">
                          <CalendarBlank size={11} weight="duotone" aria-hidden="true" />
                          {formatShortDate(plan.targetDate)}
                        </span>
                      ) : null}
                    </div>
                    {plan.note ? (
                      <p className="text-xs text-muted mt-0.5 line-clamp-2">{plan.note}</p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openAddItemSheet(plan.id, 'expense')}
                      aria-label={`Tambah pos ke ${plan.title}`}
                      className="min-h-[34px] px-2.5 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-[11.5px] font-medium text-ink hover:border-[#8538FD]/55 inline-flex items-center gap-1 active:scale-95 transition-colors"
                    >
                      <Plus size={12} weight="bold" aria-hidden="true" />
                      <span>Pos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditPlan(plan)}
                      aria-label={`Ubah rencana ${plan.title}`}
                      className="w-8 h-8 rounded-full bg-surface-alt/75 text-muted hover:text-ink flex items-center justify-center active:scale-90 transition-colors"
                    >
                      <PencilSimple size={14} weight="duotone" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingPlan(plan)}
                      aria-label={`Hapus rencana ${plan.title}`}
                      className="w-8 h-8 rounded-full bg-surface-alt/75 text-muted hover:text-danger flex items-center justify-center active:scale-90 transition-colors"
                    >
                      <Trash size={14} weight="duotone" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Per-Plan Cashflow Mini Strip (Masuk | Keluar | Sisa) */}
                <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-surface-alt/65 border border-[var(--taksa-border-subtle)] p-2.5 text-center taksa-num">
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted">Masuk</p>
                    <p className="text-xs font-semibold text-success truncate mt-0.5">
                      {formatMoney(metrics.plannedIncome, currency, { masked, compact: true })}
                    </p>
                  </div>
                  <div className="min-w-0 border-x border-[var(--taksa-border-subtle)] px-1">
                    <p className="text-[10px] text-muted">Keluar</p>
                    <p className="text-xs font-semibold text-danger truncate mt-0.5">
                      {formatMoney(metrics.plannedExpenseIncluded, currency, { masked, compact: true })}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted">Sisa Rencana</p>
                    <p
                      className={`text-xs font-semibold truncate mt-0.5 ${
                        metrics.projectedNet < 0
                          ? 'text-danger'
                          : metrics.projectedNet > 0
                            ? 'text-success'
                            : 'text-ink'
                      }`}
                    >
                      {formatMoney(metrics.projectedNet, currency, {
                        masked,
                        compact: true,
                        signed: metrics.projectedNet !== 0,
                      })}
                    </p>
                  </div>
                </div>

                {/* Progress + Variance */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2 text-[11.5px] taksa-num flex-wrap">
                    <span className="text-muted">
                      <strong className="text-ink font-semibold">
                        {metrics.doneCount}/{metrics.totalCount}
                      </strong>{' '}
                      pos tercatat
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {metrics.actualIncomeDone > 0 && metrics.incomeVariance !== 0 ? (
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            metrics.incomeVariance > 0
                              ? 'bg-success/14 text-success'
                              : 'bg-warning/16 text-warning'
                          }`}
                        >
                          Masuk{' '}
                          {formatMoney(metrics.incomeVariance, currency, {
                            masked,
                            compact: true,
                            signed: true,
                          })}
                        </span>
                      ) : null}
                      {metrics.actualExpenseDone > 0 ? (
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            metrics.expenseVariance < 0
                              ? 'bg-success/14 text-success'
                              : metrics.expenseVariance > 0
                                ? 'bg-danger/14 text-danger'
                                : 'bg-surface-alt text-muted'
                          }`}
                        >
                          {metrics.expenseVariance < 0
                            ? `Hemat ${formatMoney(Math.abs(metrics.expenseVariance), currency, { masked, compact: true })}`
                            : metrics.expenseVariance > 0
                              ? `Lewat ${formatMoney(metrics.expenseVariance, currency, { masked, compact: true })}`
                              : 'Sesuai rencana'}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <SegmentedProgressBar
                    percent={metrics.progressPercent}
                    segments={22}
                    level={
                      metrics.projectedNet < 0
                        ? 'exceeded'
                        : metrics.expenseVariance > 0
                          ? 'warning'
                          : 'safe'
                    }
                    ariaLabel={`Progres ${plan.title}: ${metrics.progressPercent}%`}
                  />
                </div>

                {/* Sub-section 1: Rencana Pemasukan */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <span className="text-[11.5px] font-semibold text-success inline-flex items-center gap-1">
                      <ArrowDown size={12} weight="bold" aria-hidden="true" />
                      <span>Rencana Masuk ({incomeItems.length})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => openAddItemSheet(plan.id, 'income')}
                      className="min-h-[28px] px-2 rounded-lg text-[11px] font-medium text-success hover:bg-success/10 inline-flex items-center gap-0.5 transition-colors"
                    >
                      <Plus size={11} weight="bold" aria-hidden="true" />
                      <span>Masuk</span>
                    </button>
                  </div>

                  {incomeItems.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => openAddItemSheet(plan.id, 'income')}
                      className="w-full min-h-[38px] rounded-xl border border-dashed border-[var(--taksa-border-subtle)] text-[11.5px] text-muted hover:text-ink hover:border-success/55 transition-colors"
                    >
                      + Tambah rencana pemasukan (gaji, bonus, proyek)
                    </button>
                  ) : (
                    <div className="rounded-2xl bg-surface-alt/45 border border-[var(--taksa-border-subtle)] divide-y divide-[var(--taksa-border-subtle)] overflow-hidden">
                      {incomeItems.map((item) => {
                        const w = item.walletId ? walletMap.get(item.walletId) : null;
                        const cat = item.categoryId ? categoryMap.get(item.categoryId) : null;
                        const reopening = reopenAction.isBusy(item.id);
                        const actualVal = item.actualAmount ?? item.estimatedAmount;
                        const diffActual = item.isDone && actualVal !== item.estimatedAmount;

                        return (
                          <div
                            key={item.id}
                            className="px-3 py-2.5 flex items-center justify-between gap-2.5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-success/14 text-success shrink-0">
                                  Masuk
                                </span>
                                <p
                                  className={`text-[13.5px] font-medium truncate ${
                                    item.isDone ? 'line-through text-muted' : 'text-ink'
                                  }`}
                                >
                                  {item.name}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[11.5px] text-muted taksa-num flex-wrap">
                                <span className="text-success font-semibold">
                                  {formatMoney(item.isDone ? actualVal : item.estimatedAmount, currency, {
                                    masked,
                                    signed: true,
                                  })}
                                </span>
                                {diffActual ? (
                                  <span className="line-through text-[10.5px] opacity-75">
                                    {formatMoney(item.estimatedAmount, currency, { masked, compact: true })}
                                  </span>
                                ) : null}
                                {w ? <span className="truncate">· {w.name}</span> : null}
                                {cat ? <span className="truncate">· {cat.name}</span> : null}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {item.isDone ? (
                                <>
                                  <span
                                    aria-label="Sudah diterima dan dicatat"
                                    className="w-7 h-7 rounded-full bg-success/14 text-success flex items-center justify-center"
                                  >
                                    <CheckCircle size={15} weight="fill" aria-hidden="true" />
                                  </span>
                                  <button
                                    type="button"
                                    disabled={reopening}
                                    aria-busy={reopening || undefined}
                                    onClick={() =>
                                      void reopenAction.run(item.id, () =>
                                        reopenSpendingPlanItem(plan.id, item.id),
                                      )
                                    }
                                    aria-label={`Batal selesai ${item.name}`}
                                    className="min-h-[32px] px-2.5 rounded-full bg-surface border border-[var(--taksa-border-subtle)] text-[11px] font-medium text-muted hover:text-ink inline-flex items-center gap-1 disabled:opacity-50"
                                  >
                                    {reopening ? (
                                      <LoadingSpinner size={11} />
                                    ) : (
                                      <ArrowCounterClockwise size={12} weight="bold" aria-hidden="true" />
                                    )}
                                    <span>Batal</span>
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditItemSheet(plan.id, item)}
                                    aria-label={`Ubah pos ${item.name}`}
                                    className="w-8 h-8 rounded-full text-muted hover:text-ink hover:bg-surface flex items-center justify-center transition-colors"
                                  >
                                    <PencilSimple size={14} weight="duotone" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openExecuteSheet(plan.id, item)}
                                    className="min-h-[34px] px-3 rounded-full bg-success/16 text-success border border-success/30 hover:bg-success/24 text-xs font-semibold inline-flex items-center gap-1 active:scale-95 transition-colors"
                                  >
                                    <Check size={12} weight="bold" aria-hidden="true" />
                                    <span>Terima</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Sub-section 2: Rencana Pengeluaran */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <span className="text-[11.5px] font-semibold text-ink inline-flex items-center gap-1">
                      <ArrowUp size={12} weight="bold" className="text-danger" aria-hidden="true" />
                      <span>Rencana Keluar ({expenseItems.length})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => openAddItemSheet(plan.id, 'expense')}
                      className="min-h-[28px] px-2 rounded-lg text-[11px] font-medium text-primary hover:bg-[#8538FD]/10 inline-flex items-center gap-0.5 transition-colors"
                    >
                      <Plus size={11} weight="bold" aria-hidden="true" />
                      <span>Keluar</span>
                    </button>
                  </div>

                  {expenseItems.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => openAddItemSheet(plan.id, 'expense')}
                      className="w-full min-h-[38px] rounded-xl border border-dashed border-[var(--taksa-border-subtle)] text-[11.5px] text-muted hover:text-ink hover:border-[#8538FD]/55 transition-colors"
                    >
                      + Tambah rincian pengeluaran satu per satu
                    </button>
                  ) : (
                    <div className="rounded-2xl bg-surface-alt/45 border border-[var(--taksa-border-subtle)] divide-y divide-[var(--taksa-border-subtle)] overflow-hidden">
                      {expenseItems.map((item) => {
                        const pri = PRIORITY_META[item.priority];
                        const w = item.walletId ? walletMap.get(item.walletId) : null;
                        const cat = item.categoryId ? categoryMap.get(item.categoryId) : null;
                        const reopening = reopenAction.isBusy(item.id);
                        const actualVal = item.actualAmount ?? item.estimatedAmount;
                        const diffActual = item.isDone && actualVal !== item.estimatedAmount;
                        const dimmedOptional = !includeOptional && item.priority === 'optional' && !item.isDone;

                        return (
                          <div
                            key={item.id}
                            className={`px-3 py-2.5 flex items-center justify-between gap-2.5 transition-opacity ${
                              dimmedOptional ? 'opacity-55' : ''
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 ${pri.chipClass}`}
                                >
                                  {pri.label}
                                </span>
                                <p
                                  className={`text-[13.5px] font-medium truncate ${
                                    item.isDone ? 'line-through text-muted' : 'text-ink'
                                  }`}
                                >
                                  {item.name}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[11.5px] text-muted taksa-num flex-wrap">
                                <span className={item.isDone ? 'text-ink font-medium' : 'text-ink font-semibold'}>
                                  {formatMoney(item.isDone ? actualVal : item.estimatedAmount, currency, {
                                    masked,
                                  })}
                                </span>
                                {diffActual ? (
                                  <span className="line-through text-[10.5px] opacity-75">
                                    {formatMoney(item.estimatedAmount, currency, { masked, compact: true })}
                                  </span>
                                ) : null}
                                {w ? <span className="truncate">· {w.name}</span> : null}
                                {cat ? <span className="truncate">· {cat.name}</span> : null}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {item.isDone ? (
                                <>
                                  <span
                                    aria-label="Sudah dicatat ke transaksi"
                                    className="w-7 h-7 rounded-full bg-success/14 text-success flex items-center justify-center"
                                  >
                                    <CheckCircle size={15} weight="fill" aria-hidden="true" />
                                  </span>
                                  <button
                                    type="button"
                                    disabled={reopening}
                                    aria-busy={reopening || undefined}
                                    onClick={() =>
                                      void reopenAction.run(item.id, () =>
                                        reopenSpendingPlanItem(plan.id, item.id),
                                      )
                                    }
                                    aria-label={`Batal selesai ${item.name}`}
                                    className="min-h-[32px] px-2.5 rounded-full bg-surface border border-[var(--taksa-border-subtle)] text-[11px] font-medium text-muted hover:text-ink inline-flex items-center gap-1 disabled:opacity-50"
                                  >
                                    {reopening ? (
                                      <LoadingSpinner size={11} />
                                    ) : (
                                      <ArrowCounterClockwise size={12} weight="bold" aria-hidden="true" />
                                    )}
                                    <span>Batal</span>
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditItemSheet(plan.id, item)}
                                    aria-label={`Ubah pos ${item.name}`}
                                    className="w-8 h-8 rounded-full text-muted hover:text-ink hover:bg-surface flex items-center justify-center transition-colors"
                                  >
                                    <PencilSimple size={14} weight="duotone" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openExecuteSheet(plan.id, item)}
                                    className="taksa-cta-pill min-h-[34px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 active:scale-95 transition-transform"
                                  >
                                    <Check size={12} weight="bold" aria-hidden="true" />
                                    <span>Catat</span>
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Sheet 1: Create / Edit Plan */}
      <BottomSheet
        open={planSheetOpen}
        onClose={() => setPlanSheetOpen(false)}
        busy={savePlanAction.busy}
        title={editingPlanId ? 'Ubah Rencana' : 'Rencana Baru'}
        subtitle={
          editingPlanId
            ? 'Perbarui judul, target tanggal, atau catatan rencana'
            : 'Simulasi uang masuk dan pengeluaran terpisah dari saldo kas sekarang'
        }
      >
        <form onSubmit={(e) => void handleSavePlan(e)} className="flex flex-col gap-4">
          <div>
            <label htmlFor="plan-title" className="block text-xs text-muted mb-1">
              Nama Rencana
            </label>
            <input
              id="plan-title"
              type="text"
              required
              maxLength={80}
              value={planTitle}
              onChange={(e) => setPlanTitle(e.target.value)}
              placeholder="Misal: Rencana Gajian Mei atau Proyek Web"
              className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="plan-target-date" className="block text-xs text-muted mb-1">
                Target Tanggal (opsional)
              </label>
              <input
                id="plan-target-date"
                type="date"
                value={planTargetDate}
                onChange={(e) => setPlanTargetDate(e.target.value)}
                className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink taksa-num"
              />
            </div>
            <div>
              <label htmlFor="plan-note" className="block text-xs text-muted mb-1">
                Catatan Singkat
              </label>
              <input
                id="plan-note"
                type="text"
                maxLength={200}
                value={planNote}
                onChange={(e) => setPlanNote(e.target.value)}
                placeholder="Opsional"
                className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink"
              />
            </div>
          </div>

          {!editingPlanId ? (
            <div>
              <label htmlFor="plan-bulk-lines" className="block text-xs text-muted mb-1">
                Ketik Pos Masuk & Keluar Cepat (opsional, pisahkan koma/baris)
              </label>
              <textarea
                id="plan-bulk-lines"
                rows={3}
                value={planBulkText}
                onChange={(e) => setPlanBulkText(e.target.value)}
                placeholder="gaji 5jt, freelance 1,5jt, kos 800rb, beras 300rb"
                className="w-full rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 py-2.5 text-sm text-ink resize-none"
              />
              {planBulkPreview.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1.5 mt-2">
                  {planBulkPreview.map((entry) => (
                    <span
                      key={entry.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-[11px] text-ink taksa-num"
                    >
                      <span className="font-medium truncate max-w-[120px]">{entry.name}</span>
                      <span className={entry.kind === 'income' ? 'text-success font-semibold' : 'text-danger font-semibold'}>
                        {formatMoney(
                          entry.kind === 'income' ? entry.estimatedAmount : -entry.estimatedAmount,
                          currency,
                          { masked, compact: true, signed: true },
                        )}
                      </span>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {planError ? (
            <p role="alert" className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2">
              {planError}
            </p>
          ) : null}

          <ActionButton
            type="submit"
            loading={savePlanAction.busy}
            loadingLabel={editingPlanId ? 'Menyimpan perubahan...' : 'Membuat rencana...'}
            className="w-full min-h-[50px] text-sm"
          >
            {editingPlanId ? 'Simpan Perubahan' : 'Buat Rencana'}
          </ActionButton>
        </form>
      </BottomSheet>

      {/* Sheet 2: Add / Edit Plan Item (Manual 1-by-1 / Ketik Cepat / Dari Rutin) */}
      <BottomSheet
        open={itemSheetOpen}
        onClose={() => setItemSheetOpen(false)}
        busy={saveItemAction.busy || deleteItemAction.busy}
        title={editingItemId ? 'Ubah Pos Rencana' : 'Tambah Pos Rencana'}
      >
        <form onSubmit={(e) => void handleSaveItem(e)} className="flex flex-col gap-4">
          {!editingItemId ? (
            <div
              className={`grid gap-1 rounded-2xl bg-surface-alt p-1 border border-[var(--taksa-border-subtle)] ${
                activeRecurringRules.length > 0 ? 'grid-cols-3' : 'grid-cols-2'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setItemEntryMode('manual');
                  setItemError(null);
                }}
                className={`min-h-[36px] rounded-xl text-xs font-semibold transition-colors ${
                  itemEntryMode === 'manual' ? 'bg-surface text-ink shadow-xs' : 'text-muted'
                }`}
              >
                Manual
              </button>
              <button
                type="button"
                onClick={() => {
                  setItemEntryMode('bulk');
                  setItemError(null);
                }}
                className={`min-h-[36px] rounded-xl text-xs font-semibold transition-colors ${
                  itemEntryMode === 'bulk' ? 'bg-surface text-ink shadow-xs' : 'text-muted'
                }`}
              >
                Ketik Cepat
              </button>
              {activeRecurringRules.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setItemEntryMode('recurring');
                    setItemError(null);
                  }}
                  className={`min-h-[36px] rounded-xl text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 ${
                    itemEntryMode === 'recurring' ? 'bg-surface text-ink shadow-xs' : 'text-muted'
                  }`}
                >
                  <Repeat size={12} weight="bold" aria-hidden="true" />
                  <span>Rutin</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {!editingItemId && itemEntryMode === 'recurring' ? (
            <div className="flex flex-col gap-2.5">
              <p className="text-xs text-muted leading-relaxed">
                Pilih jadwal rutin yang ingin disalin masuk ke rencana ini sebagai simulasi.
              </p>
              <div className="rounded-2xl bg-surface-alt/60 border border-[var(--taksa-border-subtle)] divide-y divide-[var(--taksa-border-subtle)] max-h-[260px] overflow-y-auto">
                {activeRecurringRules.map((rule) => {
                  const checked = selectedRecurringIds.includes(rule.id);
                  return (
                    <label
                      key={rule.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleRecurringId(rule.id)}
                          className="w-4 h-4 accent-[#8538FD] rounded shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-ink truncate">{rule.title}</p>
                          <p className="text-[11px] text-muted">
                            {rule.type === 'income' ? 'Pemasukan rutin' : 'Pengeluaran rutin'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`taksa-num text-xs font-semibold shrink-0 ${
                          rule.type === 'income' ? 'text-success' : 'text-ink'
                        }`}
                      >
                        {formatMoney(rule.type === 'income' ? rule.amount : -rule.amount, currency, {
                          masked,
                          signed: true,
                        })}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : !editingItemId && itemEntryMode === 'bulk' ? (
            <>
              <div>
                <span className="block text-xs text-muted mb-1.5">Jenis Pos Otomatis / Paksa</span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'auto', label: 'Otomatis' },
                      { id: 'income', label: 'Semua Masuk' },
                      { id: 'expense', label: 'Semua Keluar' },
                    ] as const
                  ).map((opt) => {
                    const active = itemBulkKindMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setItemBulkKindMode(opt.id)}
                        className={`min-h-[38px] rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#8538FD]/16 border-[#8538FD] text-ink'
                            : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {itemBulkKindMode !== 'income' ? (
                <div>
                  <span className="block text-xs text-muted mb-1.5">Prioritas Pos Keluar</span>
                  <div className="grid grid-cols-3 gap-2">
                    {PRIORITY_OPTIONS.map((opt) => {
                      const active = itemPriority === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setItemPriority(opt.id)}
                          className={`min-h-[38px] rounded-xl border text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#8538FD]/16 border-[#8538FD] text-ink'
                              : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div>
                <label htmlFor="item-bulk-text" className="block text-xs text-muted mb-1">
                  Ketik banyak pos sekaligus (pisahkan koma atau baris baru)
                </label>
                <textarea
                  id="item-bulk-text"
                  rows={4}
                  value={itemBulkText}
                  onChange={(e) => setItemBulkText(e.target.value)}
                  placeholder={'gaji 5jt bni\nfreelance 1,5jt\nkos 800rb\nberas 250rb gopay'}
                  className="w-full rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 py-2.5 text-sm text-ink resize-none"
                />
                {itemBulkPreview.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    {itemBulkPreview.map((entry) => (
                      <span
                        key={entry.id}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-alt border border-[var(--taksa-border-subtle)] text-[11px] text-ink taksa-num"
                      >
                        <span className="font-medium truncate max-w-[125px]">{entry.name}</span>
                        <span
                          className={
                            entry.kind === 'income' ? 'text-success font-semibold' : 'text-danger font-semibold'
                          }
                        >
                          {formatMoney(
                            entry.kind === 'income' ? entry.estimatedAmount : -entry.estimatedAmount,
                            currency,
                            { masked, compact: true, signed: true },
                          )}
                        </span>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <>
              {/* Manual 1-by-1 Kind Toggle: Pemasukan vs Pengeluaran */}
              <div>
                <span className="block text-xs text-muted mb-1.5">Jenis Pos Rencana</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setItemKind('income');
                      setItemCategoryId('');
                    }}
                    className={`min-h-[42px] rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      itemKind === 'income'
                        ? 'bg-success/16 border-success text-success'
                        : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                    }`}
                  >
                    <ArrowDown size={14} weight="bold" aria-hidden="true" />
                    <span>Pemasukan (+)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setItemKind('expense');
                      setItemCategoryId('');
                    }}
                    className={`min-h-[42px] rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      itemKind === 'expense'
                        ? 'bg-[#8538FD]/16 border-[#8538FD] text-ink'
                        : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                    }`}
                  >
                    <ArrowUp size={14} weight="bold" className="text-danger" aria-hidden="true" />
                    <span>Pengeluaran (-)</span>
                  </button>
                </div>
              </div>

              {itemKind === 'expense' ? (
                <div>
                  <span className="block text-xs text-muted mb-1.5">Prioritas Pengeluaran</span>
                  <div className="grid grid-cols-3 gap-2">
                    {PRIORITY_OPTIONS.map((opt) => {
                      const active = itemPriority === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setItemPriority(opt.id)}
                          className={`min-h-[38px] rounded-xl border text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-[#8538FD]/16 border-[#8538FD] text-ink'
                              : 'bg-surface-alt border-[var(--taksa-border-subtle)] text-muted hover:text-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div>
                <label htmlFor="item-name" className="block text-xs text-muted mb-1">
                  {itemKind === 'income' ? 'Sumber Rencana Pemasukan' : 'Nama Pos Pengeluaran'}
                </label>
                <input
                  id="item-name"
                  type="text"
                  required
                  maxLength={100}
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder={
                    itemKind === 'income'
                      ? 'Misal: Gaji Bulanan atau Proyek Desain'
                      : 'Misal: Bayar Kos, Beras 10kg, atau Servis Motor'
                  }
                  className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-sm text-ink"
                />
              </div>

              <div>
                <label htmlFor="item-estimate" className="block text-xs text-muted mb-1">
                  Estimasi Nominal ({currency})
                </label>
                <input
                  id="item-estimate"
                  type="text"
                  inputMode="numeric"
                  required
                  value={itemEstimate}
                  onChange={(e) => setItemEstimate(formatNumberInput(e.target.value))}
                  placeholder={itemKind === 'income' ? '5.000.000' : '250.000'}
                  className="w-full min-h-[48px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-lg font-semibold taksa-num text-ink"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="item-wallet" className="block text-xs text-muted mb-1">
                    {itemKind === 'income' ? 'Dompet Tujuan (opsional)' : 'Dompet Sumber (opsional)'}
                  </label>
                  <TaksaSelect
                    id="item-wallet"
                    label={itemKind === 'income' ? 'Dompet Tujuan' : 'Dompet Sumber'}
                    sheetTitle={itemKind === 'income' ? 'Pilih Dompet Tujuan' : 'Pilih Dompet Sumber'}
                    value={itemWalletId}
                    onChange={setItemWalletId}
                    options={walletSelectOptions}
                  />
                </div>
                <div>
                  <label htmlFor="item-category" className="block text-xs text-muted mb-1">
                    Kategori (opsional)
                  </label>
                  <TaksaSelect
                    id="item-category"
                    label="Kategori Rencana"
                    sheetTitle={
                      itemKind === 'income' ? 'Pilih Kategori Pemasukan' : 'Pilih Kategori Pengeluaran'
                    }
                    value={itemCategoryId}
                    onChange={setItemCategoryId}
                    options={itemCategoryOptions}
                  />
                </div>
              </div>
            </>
          )}

          {itemError ? (
            <p role="alert" className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2">
              {itemError}
            </p>
          ) : null}

          <ActionButton
            type="submit"
            loading={saveItemAction.busy}
            loadingLabel="Menyimpan pos..."
            className="w-full min-h-[50px] text-sm"
          >
            {editingItemId
              ? 'Simpan Perubahan'
              : itemEntryMode === 'bulk'
                ? `Tambah ${itemBulkPreview.length || ''} Pos`
                : itemEntryMode === 'recurring'
                  ? `Masukkan ${selectedRecurringIds.length} Jadwal`
                  : itemKind === 'income'
                    ? 'Tambah Rencana Masuk'
                    : 'Tambah Rencana Keluar'}
          </ActionButton>

          {editingItemId ? (
            <button
              type="button"
              disabled={deleteItemAction.busy || saveItemAction.busy}
              onClick={() => void handleDeleteCurrentItem()}
              className="w-full min-h-[44px] rounded-full bg-danger/12 text-danger text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-danger/20 disabled:opacity-50"
            >
              {deleteItemAction.busy ? <LoadingSpinner size={14} /> : <Trash size={15} weight="duotone" aria-hidden="true" />}
              <span>Hapus Pos Ini</span>
            </button>
          ) : null}
        </form>
      </BottomSheet>

      {/* Sheet 3: Execute Item -> Record Real Income or Expense Transaction */}
      <BottomSheet
        open={execTarget !== null}
        onClose={() => setExecTarget(null)}
        busy={execItemAction.busy}
        title={execIsIncome ? 'Catat Pemasukan Nyata' : 'Catat Pengeluaran Nyata'}
        subtitle={
          execTarget
            ? `${execTarget.item.name} · Rencana ${formatMoney(execTarget.item.estimatedAmount, currency, { masked })}`
            : undefined
        }
      >
        {execTarget ? (
          <form onSubmit={(e) => void handleConfirmExecute(e)} className="flex flex-col gap-4">
            <div>
              <label htmlFor="exec-amount" className="block text-xs text-muted mb-1">
                {execIsIncome
                  ? `Nominal Aktual Diterima (${currency})`
                  : `Nominal Aktual Dibayar (${currency})`}
              </label>
              <input
                id="exec-amount"
                type="text"
                inputMode="numeric"
                required
                value={execAmount}
                onChange={(e) => setExecAmount(formatNumberInput(e.target.value))}
                className="w-full min-h-[50px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3.5 text-xl font-semibold taksa-num text-ink"
              />
              {execParsedAmount > 0 ? (
                <p
                  className={`text-xs font-medium mt-1.5 taksa-num ${
                    execIsIncome
                      ? execDelta > 0
                        ? 'text-success'
                        : execDelta < 0
                          ? 'text-warning'
                          : 'text-muted'
                      : execDelta < 0
                        ? 'text-success'
                        : execDelta > 0
                          ? 'text-danger'
                          : 'text-muted'
                  }`}
                >
                  {execIsIncome
                    ? execDelta > 0
                      ? `Lebih ${formatMoney(execDelta, currency, { masked })} dari rencana`
                      : execDelta < 0
                        ? `Kurang ${formatMoney(Math.abs(execDelta), currency, { masked })} dari rencana`
                        : 'Tepat sesuai rencana pemasukan'
                    : execDelta < 0
                      ? `Hemat ${formatMoney(Math.abs(execDelta), currency, { masked })} dari estimasi`
                      : execDelta > 0
                        ? `Melebihi estimasi ${formatMoney(execDelta, currency, { masked })}`
                        : 'Tepat sesuai estimasi'}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="exec-wallet" className="block text-xs text-muted mb-1">
                  {execIsIncome ? 'Dompet Tujuan' : 'Dompet Sumber'}
                </label>
                <TaksaSelect
                  id="exec-wallet"
                  label={execIsIncome ? 'Dompet Tujuan' : 'Dompet Sumber'}
                  sheetTitle={execIsIncome ? 'Pilih Dompet Tujuan' : 'Pilih Dompet Sumber'}
                  value={execWalletId}
                  onChange={setExecWalletId}
                  options={requiredWalletSelectOptions}
                />
              </div>
              <div>
                <label htmlFor="exec-category" className="block text-xs text-muted mb-1">
                  Kategori
                </label>
                <TaksaSelect
                  id="exec-category"
                  label="Kategori Transaksi"
                  sheetTitle={
                    execIsIncome ? 'Pilih Kategori Pemasukan' : 'Pilih Kategori Pengeluaran'
                  }
                  value={execCategoryId}
                  onChange={setExecCategoryId}
                  options={execCategoryOptions}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="exec-date" className="block text-xs text-muted mb-1">
                  Tanggal Transaksi
                </label>
                <input
                  id="exec-date"
                  type="date"
                  value={execDate}
                  onChange={(e) => setExecDate(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink taksa-num"
                />
              </div>
              <div>
                <label htmlFor="exec-note" className="block text-xs text-muted mb-1">
                  Catatan Buku Kas
                </label>
                <input
                  id="exec-note"
                  type="text"
                  maxLength={120}
                  value={execNote}
                  onChange={(e) => setExecNote(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl bg-surface-alt border border-[var(--taksa-border-subtle)] px-3 text-sm text-ink"
                />
              </div>
            </div>

            {execError ? (
              <p role="alert" className="text-xs text-danger bg-danger/10 rounded-xl px-3.5 py-2">
                {execError}
              </p>
            ) : null}

            <ActionButton
              type="submit"
              loading={execItemAction.busy}
              loadingLabel="Mencatat ke transaksi..."
              className="w-full min-h-[50px] text-sm"
            >
              {execIsIncome ? 'Catat Pemasukan ke Kas' : 'Catat Pengeluaran ke Kas'}
            </ActionButton>
          </form>
        ) : null}
      </BottomSheet>

      {/* Sheet 4: Confirm Delete Plan */}
      <BottomSheet
        open={deletingPlan !== null}
        onClose={() => setDeletingPlan(null)}
        busy={deletePlanAction.busy}
        title="Hapus Rencana"
        subtitle={deletingPlan?.title}
      >
        {deletingPlan ? (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-muted leading-relaxed">
              Rencana beserta daftar pos masuk dan keluarnya akan dihapus. Transaksi yang sudah tercatat di buku kas tetap aman dan tidak ikut terhapus.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={deletePlanAction.busy}
                onClick={() => setDeletingPlan(null)}
                className="min-h-[48px] rounded-full bg-surface-alt text-sm font-semibold text-ink disabled:opacity-50"
              >
                Batal
              </button>
              <ActionButton
                type="button"
                variant="danger"
                loading={deletePlanAction.busy}
                loadingLabel="Menghapus..."
                onClick={() => void handleConfirmDeletePlan()}
                className="min-h-[48px] text-sm"
              >
                Hapus Rencana
              </ActionButton>
            </div>
          </div>
        ) : null}
      </BottomSheet>
    </div>
  );
}
