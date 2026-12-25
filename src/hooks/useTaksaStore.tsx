import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createId, currentMonthLocal, currentTimeLocal, nowIso, todayIsoLocal } from '../data/defaultSeeds';
import {
  computeDailySafeSpend,
  computeMonthlySummary,
  resolveActiveCycleMonth,
} from '../data/balanceEngine';
import {
  buildDefaultHomeDashboardConfig,
  readHomeDashboardCacheSync,
  sanitizeHomeDashboardConfig,
  writeHomeDashboardCacheSync,
} from '../data/dashboardLayout';
import { financeRepository } from '../data/indexedDbRepository';
import {
  addQuickPreset,
  ensureBookQuickPresets,
  removeQuickPreset,
} from '../data/quickPresets';
import {
  disconnectAutoBackupFolder,
  executeAutoBackupWrite,
  hydrateAutoBackupConfig,
  isAutoBackupFolderSupported,
  readAutoBackupConfigSync,
  readLatestAutoBackupPayload,
  selectAutoBackupFolder as pickAutoBackupFolderService,
  writeAutoBackupConfig,
  type AutoBackupConfig,
} from '../data/autoBackupService';
import {
  derivePlanStatus,
  readAllSpendingPlans,
  writeAllSpendingPlans,
} from '../data/planService';
import {
  appendPendingCaptures,
  parseBankNotificationText,
  readPendingCaptures,
  toPendingCaptureItem,
  writePendingCaptures,
} from '../data/smartParser';
import {
  registerNativeBackHandler,
  requestPersistentLocalStorage,
  syncNativeStatusBar,
} from '../utils/nativeAndroid';
import {
  drainAndroidShortcutAction,
  registerAndroidShortcutListener,
  syncNativeLocalReminders,
  syncNativeWidgetSnapshot,
  type TaksaShortcutAction,
} from '../utils/nativeDeviceBridge';
import {
  drainAndroidSharedTexts,
  registerNativeSharedTextListener,
} from '../utils/nativeNotifBridge';
import type {
  CreateCategoryInput,
  CreateDebtInput,
  CreateGoalInput,
  CreateRecurringRuleInput,
  CreateTransactionInput,
  CreateWalletInput,
  RecordDebtPaymentInput,
  UpsertBudgetInput,
} from '../data/repository';
import type {
  AppSettings,
  BackupPayloadV1,
  Book,
  Budget,
  Category,
  Debt,
  HistoryPrefillFilter,
  HomeDashboardConfig,
  PendingCaptureItem,
  PendingCaptureSource,
  PlanItemKind,
  PlanPriority,
  QuickPreset,
  RecurringRule,
  SavingsGoal,
  SpendingPlan,
  SpendingPlanItem,
  ThemePreference,
  Transaction,
  Wallet,
} from '../types/finance';

export type ActiveTab =
  | 'home'
  | 'history'
  | 'budget'
  | 'plans'
  | 'more'
  | 'wallets'
  | 'recurring'
  | 'goals'
  | 'debts'
  | 'settings';

export interface UndoState {
  message: string;
  transactionId?: string;
  mode?: 'restore' | 'delete';
}

interface TaksaContextValue {
  loading: boolean;
  switchingBook: boolean;
  error: string | null;
  settings: AppSettings | null;
  books: Book[];
  activeBook: Book | null;
  wallets: Wallet[];
  allWallets: Wallet[];
  allBooksWallets: Wallet[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  recurringRules: RecurringRule[];
  dueReminders: RecurringRule[];
  goals: SavingsGoal[];
  debts: Debt[];
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  quickAddOpen: boolean;
  quickAddMode: 'expense' | 'income' | 'transfer';
  quickAddInitialTab: 'form' | 'chat';
  quickAddAutoVoice: boolean;
  editingTransaction: Transaction | null;
  openQuickAdd: (
    mode?: 'expense' | 'income' | 'transfer',
    editTx?: Transaction | null,
    initialTab?: 'form' | 'chat',
    autoVoice?: boolean,
  ) => void;
  consumeQuickAddAutoVoice: () => void;
  closeQuickAdd: () => void;
  pendingCaptures: PendingCaptureItem[];
  pendingReviewOpen: boolean;
  setPendingReviewOpen: (open: boolean) => void;
  receiptScanOpen: boolean;
  setReceiptScanOpen: (open: boolean) => void;
  quickPresets: QuickPreset[];
  presetsSheetOpen: boolean;
  setPresetsSheetOpen: (open: boolean) => void;
  createQuickPreset: (input: Omit<QuickPreset, 'id' | 'bookId'>) => Promise<void>;
  deleteQuickPreset: (id: string) => Promise<void>;
  executeQuickPreset: (preset: QuickPreset) => Promise<void>;
  spendingPlans: SpendingPlan[];
  createSpendingPlan: (input: {
    title: string;
    targetDate?: string | null;
    note?: string;
    items?: Array<{
      kind?: PlanItemKind;
      name: string;
      estimatedAmount: number;
      priority: PlanPriority;
      categoryId?: string | null;
      walletId?: string | null;
    }>;
  }) => Promise<void>;
  updateSpendingPlan: (
    planId: string,
    patch: Partial<Pick<SpendingPlan, 'title' | 'targetDate' | 'note' | 'status'>>,
  ) => Promise<void>;
  deleteSpendingPlan: (planId: string) => Promise<void>;
  addSpendingPlanItems: (
    planId: string,
    items: Array<{
      kind?: PlanItemKind;
      name: string;
      estimatedAmount: number;
      priority: PlanPriority;
      categoryId?: string | null;
      walletId?: string | null;
    }>,
  ) => Promise<void>;
  updateSpendingPlanItem: (
    planId: string,
    itemId: string,
    patch: Partial<
      Pick<SpendingPlanItem, 'kind' | 'name' | 'estimatedAmount' | 'priority' | 'categoryId' | 'walletId'>
    >,
  ) => Promise<void>;
  deleteSpendingPlanItem: (planId: string, itemId: string) => Promise<void>;
  executeSpendingPlanItem: (input: {
    planId: string;
    itemId: string;
    kind?: PlanItemKind;
    actualAmount: number;
    walletId: string;
    categoryId: string | null;
    date: string;
    time: string;
    note: string;
  }) => Promise<void>;
  reopenSpendingPlanItem: (planId: string, itemId: string) => Promise<void>;
  stageFromNotificationText: (
    rawText: string,
    source?: PendingCaptureSource,
    sourceLabel?: string,
  ) => Promise<number>;
  updatePendingCapture: (
    id: string,
    patch: Partial<Pick<PendingCaptureItem, 'walletId' | 'categoryId' | 'note' | 'amount' | 'type'>>,
  ) => Promise<void>;
  confirmPendingCapture: (id: string) => Promise<void>;
  confirmAllPendingCaptures: () => Promise<void>;
  dismissPendingCapture: (id: string) => Promise<void>;
  historyPrefill: HistoryPrefillFilter | null;
  openHistoryFiltered: (filter: HistoryPrefillFilter) => void;
  clearHistoryPrefill: () => void;
  bookSwitcherOpen: boolean;
  setBookSwitcherOpen: (open: boolean) => void;
  homeDashboard: HomeDashboardConfig;
  updateHomeDashboard: (next: HomeDashboardConfig) => Promise<void>;
  resetHomeDashboard: () => Promise<void>;
  dashboardEditorOpen: boolean;
  setDashboardEditorOpen: (open: boolean) => void;
  isLocked: boolean;
  unlockApp: () => void;
  undoState: UndoState | null;
  dismissUndo: () => void;
  performUndoDelete: () => Promise<void>;
  notify: (message: string) => void;
  refreshAll: () => Promise<void>;

  switchBook: (bookId: string) => Promise<void>;
  createBook: (name: string, currency?: string, icon?: string, initialBalance?: number) => Promise<Book>;
  updateBook: (
    id: string,
    patch: Partial<Pick<Book, 'name' | 'currency' | 'icon' | 'cycleStartDay' | 'isArchived'>>,
  ) => Promise<void>;
  deleteBook: (id: string) => Promise<void>;
  setTheme: (theme: ThemePreference) => Promise<void>;
  togglePrivacyBlur: () => Promise<void>;
  completeOnboarding: (bookName?: string, initialWalletBalance?: number) => Promise<void>;
  updateSecuritySettings: (patch: Partial<AppSettings>) => Promise<void>;

  saveTransaction: (input: Omit<CreateTransactionInput, 'bookId'>, editId?: string) => Promise<void>;
  saveMultipleTransactions: (inputs: Array<Omit<CreateTransactionInput, 'bookId'>>) => Promise<void>;
  deleteTransactionWithUndo: (id: string) => Promise<void>;
  createWallet: (input: Omit<CreateWalletInput, 'bookId'>) => Promise<void>;
  updateWallet: (
    id: string,
    patch: Partial<
      Pick<
        Wallet,
        'name' | 'type' | 'color' | 'icon' | 'provider' | 'lastFour' | 'customLogoDataUrl' | 'goldGrams' | 'goldPurity' | 'initialBalance' | 'isArchived'
      >
    >,
  ) => Promise<void>;
  deleteWallet: (id: string) => Promise<void>;
  createCategory: (input: Omit<CreateCategoryInput, 'bookId'>) => Promise<void>;
  updateCategory: (id: string, patch: Partial<Pick<Category, 'name' | 'icon' | 'color' | 'isArchived'>>) => Promise<void>;
  upsertBudget: (input: Omit<UpsertBudgetInput, 'bookId'>) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;
  createRecurringRule: (input: Omit<CreateRecurringRuleInput, 'bookId'>) => Promise<void>;
  toggleRecurringRule: (id: string, isActive: boolean) => Promise<void>;
  deleteRecurringRule: (id: string) => Promise<void>;
  confirmReminder: (ruleId: string) => Promise<void>;
  createGoal: (input: Omit<CreateGoalInput, 'bookId'>) => Promise<void>;
  adjustGoal: (goalId: string, delta: number, syncWalletId: string | null) => Promise<void>;
  createDebt: (input: Omit<CreateDebtInput, 'bookId'>) => Promise<void>;
  recordDebtPayment: (input: Omit<RecordDebtPaymentInput, 'date' | 'time'>) => Promise<void>;
  exportBackupPayload: () => Promise<BackupPayloadV1>;
  restoreBackupPayload: (payload: BackupPayloadV1) => Promise<void>;
  autoBackupConfig: AutoBackupConfig;
  autoBackupSupported: boolean;
  pickAutoBackupFolder: () => Promise<boolean>;
  toggleAutoBackupEnabled: (enabled: boolean) => Promise<void>;
  setAutoBackupKeepDays: (days: number) => Promise<void>;
  triggerAutoBackupNow: () => Promise<boolean>;
  loadAutoBackupForRestore: () => Promise<{ payload: BackupPayloadV1 | null; fileName?: string; error?: string }>;
  disconnectAutoBackup: () => Promise<void>;
  refreshAutoBackupStatus: () => Promise<void>;
}

const TaksaContext = createContext<TaksaContextValue | null>(null);

function applyThemeToDocument(pref: ThemePreference): void {
  try {
    localStorage.setItem('taksa_theme', pref);
  } catch {
    // Ignore storage quota or private mode restrictions.
  }
  const resolved =
    pref === 'system'
      ? window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark'
      : pref;
  document.documentElement.setAttribute('data-theme', resolved);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', resolved === 'dark' ? '#000000' : '#fafafc');
  }
  void syncNativeStatusBar(resolved);
}

export function TaksaProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [switchingBook, setSwitchingBook] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [allWallets, setAllWallets] = useState<Wallet[]>([]);
  const [allBooksWallets, setAllBooksWallets] = useState<Wallet[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [recurringRules, setRecurringRules] = useState<RecurringRule[]>([]);
  const [dueReminders, setDueReminders] = useState<RecurringRule[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);

  const [selectedMonth, setSelectedMonth] = useState(currentMonthLocal());
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddMode, setQuickAddMode] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [quickAddInitialTab, setQuickAddInitialTab] = useState<'form' | 'chat'>('form');
  const [quickAddAutoVoice, setQuickAddAutoVoice] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [allPendingCaptures, setAllPendingCaptures] = useState<PendingCaptureItem[]>([]);
  const [pendingReviewOpen, setPendingReviewOpen] = useState(false);
  const [receiptScanOpen, setReceiptScanOpen] = useState(false);
  const [allQuickPresets, setAllQuickPresets] = useState<QuickPreset[]>([]);
  const [presetsSheetOpen, setPresetsSheetOpen] = useState(false);
  const [allSpendingPlans, setAllSpendingPlans] = useState<SpendingPlan[]>([]);
  const spendingPlansRef = useRef<SpendingPlan[]>([]);
  const [autoBackupConfig, setAutoBackupConfig] = useState<AutoBackupConfig>(() =>
    readAutoBackupConfigSync(),
  );
  const autoBackupConfigRef = useRef<AutoBackupConfig>(autoBackupConfig);
  const autoBackupTimerRef = useRef<number | null>(null);
  const autoBackupInFlightRef = useRef(false);
  const autoBackupDirtyRef = useRef(false);
  const autoBackupHydratedRef = useRef(false);
  const autoBackupSkipNextRef = useRef(false);
  const [historyPrefill, setHistoryPrefill] = useState<HistoryPrefillFilter | null>(null);
  const [bookSwitcherOpen, setBookSwitcherOpen] = useState(false);
  const [dashboardEditorOpen, setDashboardEditorOpen] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [undoState, setUndoState] = useState<UndoState | null>(null);

  const pendingCapturesRef = useRef<PendingCaptureItem[]>([]);
  const undoTimerRef = useRef<number | null>(null);
  const initialLockCheckedRef = useRef(false);
  const switchLockRef = useRef(false);
  const syncedCycleBookRef = useRef<string | null>(null);

  const notify = useCallback(
    (message: string, transactionId?: string, mode: 'restore' | 'delete' = 'restore') => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      setUndoState({ message, transactionId, mode });
      undoTimerRef.current = window.setTimeout(() => {
        setUndoState(null);
        undoTimerRef.current = null;
      }, 5000);
    },
    [],
  );

  const dismissUndo = useCallback(() => {
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoState(null);
  }, []);

  const loadBookData = useCallback(async (bookId: string, loadedSettings: AppSettings) => {
    const today = todayIsoLocal();
    const recurringResult = await financeRepository.processDueRecurringRules(bookId, today);
    const [
      bookList,
      walletList,
      allBookWalletList,
      categoryList,
      txList,
      budgetList,
      ruleList,
      goalList,
      debtList,
      savedPending,
      savedPlans,
    ] = await Promise.all([
      financeRepository.listBooks(false),
      financeRepository.listWallets(bookId, true),
      financeRepository.listAllWallets(true),
      financeRepository.listCategories(bookId, true),
      financeRepository.listTransactions(bookId, false),
      financeRepository.listBudgets(bookId),
      financeRepository.listRecurringRules(bookId),
      financeRepository.listGoals(bookId),
      financeRepository.listDebts(bookId),
      readPendingCaptures(),
      readAllSpendingPlans(),
    ]);

    setSettings(loadedSettings);
    writeHomeDashboardCacheSync(sanitizeHomeDashboardConfig(loadedSettings.homeDashboard));
    setBooks(bookList);
    setAllWallets(walletList);
    setAllBooksWallets(allBookWalletList);
    setCategories(categoryList);
    setTransactions(txList);
    setBudgets(budgetList);
    setRecurringRules(ruleList);
    setDueReminders(recurringResult.dueReminders);
    setGoals(goalList);
    setDebts(debtList);
    pendingCapturesRef.current = savedPending;
    setAllPendingCaptures(savedPending);
    spendingPlansRef.current = savedPlans;
    setAllSpendingPlans(savedPlans);

    const ensuredPresets = await ensureBookQuickPresets(bookId, walletList, categoryList);
    setAllQuickPresets(ensuredPresets);

    const activeBookObj = bookList.find((b) => b.id === bookId) ?? bookList[0];
    const activeCycleDay = activeBookObj?.cycleStartDay ?? 1;
    const activeCycleMonth = resolveActiveCycleMonth(today, activeCycleDay);
    if (
      activeBookObj &&
      syncedCycleBookRef.current !== `${activeBookObj.id}:${activeCycleDay}`
    ) {
      syncedCycleBookRef.current = `${activeBookObj.id}:${activeCycleDay}`;
      setSelectedMonth(activeCycleMonth);
    }

    // Keep Android Home Screen Widgets synchronized with live active book balance & monthly cashflow
    const activeWalletsForWidget = walletList.filter((w) => !w.isArchived);
    const totalBalance = activeWalletsForWidget.reduce((sum, w) => sum + w.currentBalance, 0);
    const monthlySummary = computeMonthlySummary(txList, bookId, activeCycleMonth, activeCycleDay);
    const dailySafe = computeDailySafeSpend(txList, budgetList, bookId, today, activeCycleDay);
    void syncNativeWidgetSnapshot({
      bookName: activeBookObj?.name ?? 'Pribadi',
      cycleLabel: dailySafe.cycle.label,
      currency: activeBookObj?.currency ?? 'IDR',
      totalBalance,
      monthlyIncome: monthlySummary.income,
      monthlyExpense: monthlySummary.expense,
      dailySafeRemaining: dailySafe.todayRemaining,
      privacyMasked: Boolean(loadedSettings.privacyBlur),
    });

    // Keep native Android local reminders synchronized with latest transaction date & active bills
    const latestTxDate =
      txList.find((t) => t.deletedAt === null)?.date ?? null;
    const upcomingBills = ruleList
      .filter((r) => r.isActive && r.type === 'expense')
      .map((r) => ({
        id: r.id,
        title: r.title,
        amount: r.amount,
        dueDate: r.nextRunDate,
      }));
    void syncNativeLocalReminders({
      dailyEnabled: Boolean(loadedSettings.dailyReminderEnabled),
      dailyTime: loadedSettings.dailyReminderTime || '21:00',
      billH1Enabled: loadedSettings.billReminderH1Enabled ?? true,
      lastTxDate: latestTxDate,
      upcomingBills,
    });

    if (recurringResult.autoCreated.length > 0) {
      notify(`${recurringResult.autoCreated.length} transaksi rutin dicatat otomatis.`);
    }
  }, [notify]);

  const refreshAll = useCallback(async () => {
    try {
      setError(null);
      const currentSettings = await financeRepository.ensureInitialized();
      applyThemeToDocument(currentSettings.theme);
      if (!initialLockCheckedRef.current) {
        initialLockCheckedRef.current = true;
        if (currentSettings.pinEnabled && currentSettings.pinHash && currentSettings.pinSalt) {
          setIsLocked(true);
        }
      }
      await loadBookData(currentSettings.activeBookId, currentSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data lokal IndexedDB.');
    } finally {
      setLoading(false);
    }
  }, [loadBookData]);

  useEffect(() => {
    void requestPersistentLocalStorage();
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    const moreSubTabs: ActiveTab[] = ['plans', 'wallets', 'recurring', 'goals', 'debts', 'settings'];
    return registerNativeBackHandler(() => {
      if (quickAddOpen) {
        setQuickAddOpen(false);
        setEditingTransaction(null);
        return true;
      }
      if (presetsSheetOpen) {
        setPresetsSheetOpen(false);
        return true;
      }
      if (receiptScanOpen) {
        setReceiptScanOpen(false);
        return true;
      }
      if (pendingReviewOpen) {
        setPendingReviewOpen(false);
        return true;
      }
      if (bookSwitcherOpen) {
        setBookSwitcherOpen(false);
        return true;
      }
      if (dashboardEditorOpen) {
        setDashboardEditorOpen(false);
        return true;
      }
      const openDialogs = document.querySelectorAll('dialog.taksa-sheet[open]');
      if (openDialogs.length > 0) {
        const topDialog = openDialogs[openDialogs.length - 1] as HTMLDialogElement;
        topDialog.dispatchEvent(new Event('cancel', { cancelable: true }));
        return true;
      }
      if (moreSubTabs.includes(activeTab)) {
        setActiveTab('more');
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    });
  }, [activeTab, bookSwitcherOpen, dashboardEditorOpen, pendingReviewOpen, presetsSheetOpen, quickAddOpen, receiptScanOpen]);

  useEffect(() => {
    if (!settings || settings.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const handler = () => applyThemeToDocument('system');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [settings]);

  // Auto-lock when app stays hidden longer than autoLockMinutes.
  useEffect(() => {
    if (!settings?.pinEnabled || !settings.pinHash || settings.autoLockMinutes <= 0) return;
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.hidden) {
        hiddenAt = Date.now();
      } else if (hiddenAt !== null) {
        const elapsedMin = (Date.now() - hiddenAt) / 60_000;
        if (elapsedMin >= settings.autoLockMinutes) {
          setIsLocked(true);
        }
        hiddenAt = null;
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [settings?.pinEnabled, settings?.pinHash, settings?.autoLockMinutes]);

  const activeBook = useMemo(
    () => books.find((b) => b.id === settings?.activeBookId) ?? books[0] ?? null,
    [books, settings?.activeBookId],
  );

  const wallets = useMemo(() => allWallets.filter((w) => !w.isArchived), [allWallets]);

  const pendingCaptures = useMemo(
    () =>
      allPendingCaptures.filter((item) => item.bookId === (activeBook?.id ?? settings?.activeBookId)),
    [activeBook?.id, allPendingCaptures, settings?.activeBookId],
  );

  const quickPresets = useMemo(
    () =>
      allQuickPresets.filter((item) => item.bookId === (activeBook?.id ?? settings?.activeBookId)),
    [activeBook?.id, allQuickPresets, settings?.activeBookId],
  );

  const spendingPlans = useMemo(
    () =>
      allSpendingPlans.filter((plan) => plan.bookId === (activeBook?.id ?? settings?.activeBookId)),
    [activeBook?.id, allSpendingPlans, settings?.activeBookId],
  );

  const openQuickAdd = useCallback(
    (
      mode: 'expense' | 'income' | 'transfer' = 'expense',
      editTx: Transaction | null = null,
      initialTab: 'form' | 'chat' = 'form',
      autoVoice = false,
    ) => {
      setEditingTransaction(editTx);
      setQuickAddMode(editTx ? editTx.type : mode);
      setQuickAddInitialTab(editTx ? 'form' : initialTab);
      setQuickAddAutoVoice(!editTx && initialTab === 'chat' && autoVoice);
      setQuickAddOpen(true);
    },
    [],
  );

  const consumeQuickAddAutoVoice = useCallback(() => {
    setQuickAddAutoVoice(false);
  }, []);

  const closeQuickAdd = useCallback(() => {
    setQuickAddOpen(false);
    setQuickAddAutoVoice(false);
    setEditingTransaction(null);
  }, []);

  const openHistoryFiltered = useCallback((filter: HistoryPrefillFilter) => {
    setHistoryPrefill(filter);
    setActiveTab('history');
  }, []);

  const clearHistoryPrefill = useCallback(() => {
    setHistoryPrefill(null);
  }, []);

  const stageFromNotificationText = useCallback(
    async (
      rawText: string,
      source: PendingCaptureSource = 'paste',
      sourceLabel?: string,
    ): Promise<number> => {
      const targetBookId = activeBook?.id ?? settings?.activeBookId;
      if (!targetBookId) return 0;
      const parsed = parseBankNotificationText(rawText, {
        bookId: targetBookId,
        wallets,
        categories,
        transactions,
        defaultDate: todayIsoLocal(),
        defaultTime: currentTimeLocal(),
        source,
        sourceLabel,
      });
      if (parsed.length === 0) return 0;
      const items = parsed.map((p) => toPendingCaptureItem(targetBookId, p));
      const { items: nextAll, addedCount } = await appendPendingCaptures(items);
      pendingCapturesRef.current = nextAll;
      setAllPendingCaptures(nextAll);
      if (addedCount > 0) {
        notify(`${addedCount} transaksi masuk antrean Perlu Dicek.`);
      }
      return addedCount;
    },
    [activeBook?.id, categories, notify, settings?.activeBookId, transactions, wallets],
  );

  const updatePendingCapture = useCallback(
    async (
      id: string,
      patch: Partial<Pick<PendingCaptureItem, 'walletId' | 'categoryId' | 'note' | 'amount' | 'type'>>,
    ) => {
      const next = pendingCapturesRef.current.map((item) =>
        item.id === id ? { ...item, ...patch } : item,
      );
      pendingCapturesRef.current = next;
      setAllPendingCaptures(next);
      await writePendingCaptures(next);
    },
    [],
  );

  const confirmPendingCapture = useCallback(
    async (id: string) => {
      if (!settings) return;
      const target = pendingCapturesRef.current.find((item) => item.id === id);
      if (!target) return;
      const fallbackWalletId = wallets[0]?.id ?? '';
      const resolvedWalletId = wallets.some((w) => w.id === target.walletId)
        ? target.walletId
        : fallbackWalletId;
      if (!resolvedWalletId) return;

      await financeRepository.createTransaction({
        bookId: target.bookId,
        type: target.type,
        amount: target.amount,
        walletId: resolvedWalletId,
        toWalletId: target.type === 'transfer' ? target.toWalletId : null,
        adminFee: 0,
        categoryId: target.type === 'transfer' ? null : target.categoryId,
        date: target.date,
        time: target.time,
        note: target.note,
      });

      const remaining = pendingCapturesRef.current.filter((item) => item.id !== id);
      pendingCapturesRef.current = remaining;
      setAllPendingCaptures(remaining);
      await writePendingCaptures(remaining);
      await loadBookData(settings.activeBookId, settings);
      notify('Transaksi dikonfirmasi.');
    },
    [loadBookData, notify, settings, wallets],
  );

  const confirmAllPendingCaptures = useCallback(async () => {
    if (!settings) return;
    const bookId = activeBook?.id ?? settings.activeBookId;
    const targets = pendingCapturesRef.current.filter((item) => item.bookId === bookId);
    if (targets.length === 0) return;
    const fallbackWalletId = wallets[0]?.id ?? '';
    if (!fallbackWalletId) return;

    for (const target of targets) {
      const resolvedWalletId = wallets.some((w) => w.id === target.walletId)
        ? target.walletId
        : fallbackWalletId;
      await financeRepository.createTransaction({
        bookId: target.bookId,
        type: target.type,
        amount: target.amount,
        walletId: resolvedWalletId,
        toWalletId: target.type === 'transfer' ? target.toWalletId : null,
        adminFee: 0,
        categoryId: target.type === 'transfer' ? null : target.categoryId,
        date: target.date,
        time: target.time,
        note: target.note,
      });
    }

    const remaining = pendingCapturesRef.current.filter((item) => item.bookId !== bookId);
    pendingCapturesRef.current = remaining;
    setAllPendingCaptures(remaining);
    await writePendingCaptures(remaining);
    await loadBookData(settings.activeBookId, settings);
    notify(`${targets.length} transaksi dikonfirmasi.`);
  }, [activeBook?.id, loadBookData, notify, settings, wallets]);

  const dismissPendingCapture = useCallback(async (id: string) => {
    const remaining = pendingCapturesRef.current.filter((item) => item.id !== id);
    pendingCapturesRef.current = remaining;
    setAllPendingCaptures(remaining);
    await writePendingCaptures(remaining);
  }, []);

  const createQuickPreset = useCallback(
    async (input: Omit<QuickPreset, 'id' | 'bookId'>) => {
      const bookId = activeBook?.id ?? settings?.activeBookId;
      if (!bookId) return;
      const updated = await addQuickPreset({ ...input, bookId });
      setAllQuickPresets(updated);
      notify(`Preset "${input.label.trim()}" ditambahkan.`);
    },
    [activeBook?.id, notify, settings?.activeBookId],
  );

  const deleteQuickPreset = useCallback(
    async (id: string) => {
      const updated = await removeQuickPreset(id);
      setAllQuickPresets(updated);
      notify('Preset dihapus.');
    },
    [notify],
  );

  const executeQuickPreset = useCallback(
    async (preset: QuickPreset) => {
      if (!settings) return;
      const bookId = activeBook?.id ?? settings.activeBookId;
      const resolvedWalletId =
        preset.walletId && wallets.some((w) => w.id === preset.walletId)
          ? preset.walletId
          : wallets[0]?.id ?? '';
      if (!resolvedWalletId) {
        notify('Tambahkan dompet terlebih dahulu.');
        return;
      }
      const created = await financeRepository.createTransaction({
        bookId,
        type: preset.type,
        amount: preset.amount,
        walletId: resolvedWalletId,
        toWalletId: null,
        adminFee: 0,
        categoryId: preset.categoryId,
        date: todayIsoLocal(),
        time: currentTimeLocal(),
        note: preset.note || preset.label,
      });
      await loadBookData(settings.activeBookId, settings);
      notify(`"${preset.label}" dicatat.`, created.id, 'delete');
    },
    [activeBook?.id, loadBookData, notify, settings, wallets],
  );

  const persistSpendingPlans = useCallback(async (nextAll: SpendingPlan[]) => {
    const saved = await writeAllSpendingPlans(nextAll);
    spendingPlansRef.current = saved;
    setAllSpendingPlans(saved);
  }, []);

  const createSpendingPlan = useCallback(
    async (input: {
      title: string;
      targetDate?: string | null;
      note?: string;
      items?: Array<{
        kind?: PlanItemKind;
        name: string;
        estimatedAmount: number;
        priority: PlanPriority;
        categoryId?: string | null;
        walletId?: string | null;
      }>;
    }) => {
      const bookId = activeBook?.id ?? settings?.activeBookId;
      if (!bookId) return;
      const trimmedTitle = input.title.trim();
      if (!trimmedTitle) return;
      const ts = nowIso();
      const normalizedItems: SpendingPlanItem[] = (input.items ?? [])
        .filter((it) => it.name.trim() && it.estimatedAmount > 0)
        .map((it) => ({
          id: createId(),
          kind: it.kind === 'income' ? 'income' : 'expense',
          name: it.name.trim().slice(0, 100),
          estimatedAmount: Math.max(1, Math.round(it.estimatedAmount)),
          actualAmount: null,
          priority: it.priority,
          categoryId: it.categoryId ?? null,
          walletId: it.walletId ?? null,
          isDone: false,
          transactionId: null,
          doneAt: null,
        }));
      const created: SpendingPlan = {
        id: createId(),
        bookId,
        title: trimmedTitle.slice(0, 80),
        targetDate: input.targetDate || null,
        note: (input.note ?? '').trim().slice(0, 200),
        status: derivePlanStatus(normalizedItems),
        items: normalizedItems,
        createdAt: ts,
        updatedAt: ts,
      };
      await persistSpendingPlans([created, ...spendingPlansRef.current]);
      notify(`Rencana "${created.title}" dibuat.`);
    },
    [activeBook?.id, notify, persistSpendingPlans, settings?.activeBookId],
  );

  const updateSpendingPlan = useCallback(
    async (
      planId: string,
      patch: Partial<Pick<SpendingPlan, 'title' | 'targetDate' | 'note' | 'status'>>,
    ) => {
      const ts = nowIso();
      const next = spendingPlansRef.current.map((plan) => {
        if (plan.id !== planId) return plan;
        const nextTitle = patch.title !== undefined ? patch.title.trim() || plan.title : plan.title;
        return {
          ...plan,
          ...patch,
          title: nextTitle.slice(0, 80),
          note: patch.note !== undefined ? patch.note.trim().slice(0, 200) : plan.note,
          updatedAt: ts,
        };
      });
      await persistSpendingPlans(next);
      notify('Rencana diperbarui.');
    },
    [notify, persistSpendingPlans],
  );

  const deleteSpendingPlan = useCallback(
    async (planId: string) => {
      const next = spendingPlansRef.current.filter((p) => p.id !== planId);
      await persistSpendingPlans(next);
      notify('Rencana dihapus.');
    },
    [notify, persistSpendingPlans],
  );

  const addSpendingPlanItems = useCallback(
    async (
      planId: string,
      items: Array<{
        kind?: PlanItemKind;
        name: string;
        estimatedAmount: number;
        priority: PlanPriority;
        categoryId?: string | null;
        walletId?: string | null;
      }>,
    ) => {
      const cleanNew: SpendingPlanItem[] = items
        .filter((it) => it.name.trim() && it.estimatedAmount > 0)
        .map((it) => ({
          id: createId(),
          kind: it.kind === 'income' ? 'income' : 'expense',
          name: it.name.trim().slice(0, 100),
          estimatedAmount: Math.max(1, Math.round(it.estimatedAmount)),
          actualAmount: null,
          priority: it.priority,
          categoryId: it.categoryId ?? null,
          walletId: it.walletId ?? null,
          isDone: false,
          transactionId: null,
          doneAt: null,
        }));
      if (cleanNew.length === 0) return;
      const ts = nowIso();
      const next = spendingPlansRef.current.map((plan) => {
        if (plan.id !== planId) return plan;
        const mergedItems = [...plan.items, ...cleanNew];
        return {
          ...plan,
          items: mergedItems,
          status: derivePlanStatus(mergedItems),
          updatedAt: ts,
        };
      });
      await persistSpendingPlans(next);
      notify(cleanNew.length === 1 ? 'Pos rencana ditambahkan.' : `${cleanNew.length} pos rencana ditambahkan.`);
    },
    [notify, persistSpendingPlans],
  );

  const updateSpendingPlanItem = useCallback(
    async (
      planId: string,
      itemId: string,
      patch: Partial<
        Pick<SpendingPlanItem, 'kind' | 'name' | 'estimatedAmount' | 'priority' | 'categoryId' | 'walletId'>
      >,
    ) => {
      const ts = nowIso();
      const next = spendingPlansRef.current.map((plan) => {
        if (plan.id !== planId) return plan;
        const updatedItems = plan.items.map((item) => {
          if (item.id !== itemId) return item;
          return {
            ...item,
            ...patch,
            name: patch.name !== undefined ? patch.name.trim().slice(0, 100) || item.name : item.name,
            estimatedAmount:
              patch.estimatedAmount !== undefined && patch.estimatedAmount > 0
                ? Math.round(patch.estimatedAmount)
                : item.estimatedAmount,
          };
        });
        return { ...plan, items: updatedItems, updatedAt: ts };
      });
      await persistSpendingPlans(next);
      notify('Pos rencana diperbarui.');
    },
    [notify, persistSpendingPlans],
  );

  const deleteSpendingPlanItem = useCallback(
    async (planId: string, itemId: string) => {
      const ts = nowIso();
      const next = spendingPlansRef.current.map((plan) => {
        if (plan.id !== planId) return plan;
        const remaining = plan.items.filter((item) => item.id !== itemId);
        return {
          ...plan,
          items: remaining,
          status: derivePlanStatus(remaining),
          updatedAt: ts,
        };
      });
      await persistSpendingPlans(next);
      notify('Pos rencana dihapus.');
    },
    [notify, persistSpendingPlans],
  );

  const executeSpendingPlanItem = useCallback(
    async (input: {
      planId: string;
      itemId: string;
      kind?: PlanItemKind;
      actualAmount: number;
      walletId: string;
      categoryId: string | null;
      date: string;
      time: string;
      note: string;
    }) => {
      if (!settings) return;
      const bookId = activeBook?.id ?? settings.activeBookId;
      const resolvedWalletId = wallets.some((w) => w.id === input.walletId)
        ? input.walletId
        : wallets[0]?.id ?? '';
      if (!resolvedWalletId) {
        notify('Tambahkan dompet terlebih dahulu.');
        return;
      }
      const targetPlan = spendingPlansRef.current.find((p) => p.id === input.planId);
      const targetItem = targetPlan?.items.find((it) => it.id === input.itemId);
      const resolvedKind: PlanItemKind =
        input.kind === 'income' || targetItem?.kind === 'income' ? 'income' : 'expense';

      const createdTx = await financeRepository.createTransaction({
        bookId,
        type: resolvedKind,
        amount: Math.max(1, Math.round(input.actualAmount)),
        walletId: resolvedWalletId,
        toWalletId: null,
        adminFee: 0,
        categoryId: input.categoryId,
        date: input.date,
        time: input.time,
        note: input.note.trim() || 'Realisasi Rencana',
      });

      const ts = nowIso();
      const next = spendingPlansRef.current.map((plan) => {
        if (plan.id !== input.planId) return plan;
        const updatedItems = plan.items.map((item) =>
          item.id === input.itemId
            ? {
                ...item,
                isDone: true,
                actualAmount: createdTx.amount,
                walletId: resolvedWalletId,
                categoryId: input.categoryId,
                transactionId: createdTx.id,
                doneAt: ts,
              }
            : item,
        );
        return {
          ...plan,
          items: updatedItems,
          status: derivePlanStatus(updatedItems),
          updatedAt: ts,
        };
      });
      await persistSpendingPlans(next);
      await loadBookData(settings.activeBookId, settings);
      notify(
        resolvedKind === 'income'
          ? `"${input.note.trim() || 'Pos rencana'}" dicatat sebagai pemasukan.`
          : `"${input.note.trim() || 'Pos rencana'}" dicatat sebagai pengeluaran.`,
      );
    },
    [activeBook?.id, loadBookData, notify, persistSpendingPlans, settings, wallets],
  );

  const reopenSpendingPlanItem = useCallback(
    async (planId: string, itemId: string) => {
      const ts = nowIso();
      const next = spendingPlansRef.current.map((plan) => {
        if (plan.id !== planId) return plan;
        const updatedItems = plan.items.map((item) =>
          item.id === itemId
            ? {
                ...item,
                isDone: false,
                actualAmount: null,
                transactionId: null,
                doneAt: null,
              }
            : item,
        );
        return {
          ...plan,
          items: updatedItems,
          status: derivePlanStatus(updatedItems),
          updatedAt: ts,
        };
      });
      await persistSpendingPlans(next);
      notify('Pos dibuka kembali. Transaksi lama di Riwayat tetap tersimpan.');
    },
    [notify, persistSpendingPlans],
  );

  useEffect(() => {
    if (loading || isLocked) return;
    const handleShortcut = (action: TaksaShortcutAction) => {
      if (action === 'quick-chat') {
        openQuickAdd('expense', null, 'chat', false);
      } else if (action === 'quick-voice') {
        openQuickAdd('expense', null, 'chat', true);
      } else if (action === 'expense') {
        openQuickAdd('expense', null, 'form', false);
      } else if (action === 'income') {
        openQuickAdd('income', null, 'form', false);
      } else if (action === 'scan-receipt') {
        setReceiptScanOpen(true);
      } else if (action === 'transfer') {
        openQuickAdd('transfer', null, 'form', false);
      }
    };

    void drainAndroidShortcutAction().then((action) => {
      if (action) handleShortcut(action);
    });
    const unsub = registerAndroidShortcutListener(handleShortcut);
    const onVis = () => {
      if (!document.hidden) {
        void drainAndroidShortcutAction().then((action) => {
          if (action) handleShortcut(action);
        });
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [isLocked, loading, openQuickAdd]);

  useEffect(() => {
    if (loading || !activeBook || wallets.length === 0) return;
    const drainNative = async () => {
      const shared = await drainAndroidSharedTexts();
      for (const s of shared) {
        if (s.text) {
          const added = await stageFromNotificationText(s.text, 'share', 'Teks Dibagikan');
          if (added > 0) setPendingReviewOpen(true);
        }
      }
    };

    void drainNative();
    const unsub = registerNativeSharedTextListener((s) => {
      if (s.text) {
        void stageFromNotificationText(s.text, 'share', 'Teks Dibagikan').then((added) => {
          if (added > 0) setPendingReviewOpen(true);
        });
      }
    });
    const onVis = () => {
      if (!document.hidden) void drainNative();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [activeBook, loading, stageFromNotificationText, wallets.length]);

  const switchBook = useCallback(
    async (bookId: string) => {
      if (switchLockRef.current) return;
      switchLockRef.current = true;
      setSwitchingBook(true);
      try {
        const updated = await financeRepository.updateSettings({ activeBookId: bookId });
        await loadBookData(bookId, updated);
      } finally {
        switchLockRef.current = false;
        setSwitchingBook(false);
      }
    },
    [loadBookData],
  );

  const createBook = useCallback(
    async (name: string, currency = 'IDR', icon = 'Briefcase', initialBalance = 0) => {
      const created = await financeRepository.createBook(name, currency, icon, initialBalance);
      const updated = await financeRepository.updateSettings({ activeBookId: created.id });
      await loadBookData(created.id, updated);
      notify(`Buku kas "${created.name}" dibuat.`);
      return created;
    },
    [loadBookData, notify],
  );

  const updateBook = useCallback(
    async (
      id: string,
      patch: Partial<Pick<Book, 'name' | 'currency' | 'icon' | 'cycleStartDay' | 'isArchived'>>,
    ) => {
      await financeRepository.updateBook(id, patch);
      await refreshAll();
      notify('Buku kas diperbarui.');
    },
    [notify, refreshAll],
  );

  const deleteBook = useCallback(
    async (id: string) => {
      await financeRepository.deleteBook(id);
      await refreshAll();
      notify('Buku kas dihapus.');
    },
    [notify, refreshAll],
  );

  const setTheme = useCallback(async (theme: ThemePreference) => {
    applyThemeToDocument(theme);
    const updated = await financeRepository.updateSettings({ theme });
    setSettings(updated);
  }, []);

  const homeDashboard = useMemo(
    () =>
      sanitizeHomeDashboardConfig(
        settings?.homeDashboard ?? readHomeDashboardCacheSync() ?? buildDefaultHomeDashboardConfig(),
      ),
    [settings?.homeDashboard],
  );

  const updateHomeDashboard = useCallback(async (next: HomeDashboardConfig) => {
    const clean = sanitizeHomeDashboardConfig(next);
    writeHomeDashboardCacheSync(clean);
    setSettings((prev) => (prev ? { ...prev, homeDashboard: clean } : prev));
    const updated = await financeRepository.updateSettings({ homeDashboard: clean });
    setSettings(updated);
  }, []);

  const resetHomeDashboard = useCallback(async () => {
    const def = buildDefaultHomeDashboardConfig();
    writeHomeDashboardCacheSync(def);
    setSettings((prev) => (prev ? { ...prev, homeDashboard: def } : prev));
    const updated = await financeRepository.updateSettings({ homeDashboard: def });
    setSettings(updated);
    notify('Dashboard dikembalikan ke bawaan.');
  }, [notify]);

  const togglePrivacyBlur = useCallback(async () => {
    if (!settings) return;
    const updated = await financeRepository.updateSettings({ privacyBlur: !settings.privacyBlur });
    setSettings(updated);
    const bookId = activeBook?.id ?? updated.activeBookId;
    const cycleDay = activeBook?.cycleStartDay ?? 1;
    const today = todayIsoLocal();
    const cycleMonth = resolveActiveCycleMonth(today, cycleDay);
    const totalBalance = wallets.reduce((sum, w) => sum + w.currentBalance, 0);
    const monthlySummary = computeMonthlySummary(transactions, bookId, cycleMonth, cycleDay);
    const dailySafe = computeDailySafeSpend(transactions, budgets, bookId, today, cycleDay);
    void syncNativeWidgetSnapshot({
      bookName: activeBook?.name ?? 'Pribadi',
      cycleLabel: dailySafe.cycle.label,
      currency: activeBook?.currency ?? 'IDR',
      totalBalance,
      monthlyIncome: monthlySummary.income,
      monthlyExpense: monthlySummary.expense,
      dailySafeRemaining: dailySafe.todayRemaining,
      privacyMasked: Boolean(updated.privacyBlur),
    });
  }, [activeBook, budgets, settings, transactions, wallets]);

  const completeOnboarding = useCallback(
    async (bookName?: string, initialWalletBalance?: number) => {
      if (!settings) return;
      if (bookName && bookName.trim() && activeBook && bookName.trim() !== activeBook.name) {
        await financeRepository.updateBook(activeBook.id, { name: bookName.trim() });
      }
      if (
        initialWalletBalance !== undefined &&
        initialWalletBalance > 0 &&
        wallets[0] &&
        wallets[0].initialBalance === 0
      ) {
        await financeRepository.createTransaction({
          bookId: settings.activeBookId,
          type: 'income',
          amount: initialWalletBalance,
          walletId: wallets[0].id,
          categoryId: categories.find((c) => c.type === 'income')?.id ?? null,
          date: todayIsoLocal(),
          time: currentTimeLocal(),
          note: 'Saldo awal',
        });
      }
      const updated = await financeRepository.updateSettings({ onboardingCompleted: true });
      await loadBookData(updated.activeBookId, updated);
    },
    [activeBook, categories, loadBookData, settings, wallets],
  );

  const updateSecuritySettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const updated = await financeRepository.updateSettings(patch);
      setSettings(updated);
      if (
        patch.dailyReminderEnabled !== undefined ||
        patch.dailyReminderTime !== undefined ||
        patch.billReminderH1Enabled !== undefined
      ) {
        const latestTxDate = transactions.find((t) => t.deletedAt === null)?.date ?? null;
        const upcomingBills = recurringRules
          .filter((r) => r.isActive && r.type === 'expense')
          .map((r) => ({
            id: r.id,
            title: r.title,
            amount: r.amount,
            dueDate: r.nextRunDate,
          }));
        void syncNativeLocalReminders({
          dailyEnabled: Boolean(updated.dailyReminderEnabled),
          dailyTime: updated.dailyReminderTime || '21:00',
          billH1Enabled: updated.billReminderH1Enabled ?? true,
          lastTxDate: latestTxDate,
          upcomingBills,
        });
      }
    },
    [recurringRules, transactions],
  );

  const saveTransaction = useCallback(
    async (input: Omit<CreateTransactionInput, 'bookId'>, editId?: string) => {
      if (!settings) return;
      if (editId) {
        await financeRepository.updateTransaction(editId, { ...input, bookId: settings.activeBookId });
        notify('Transaksi diperbarui.');
      } else {
        const created = await financeRepository.createTransaction({
          ...input,
          bookId: settings.activeBookId,
        });
        const isCrossBook =
          created.type === 'transfer' &&
          Boolean(created.toBookId) &&
          created.toBookId !== (created.fromBookId ?? created.bookId);
        notify(isCrossBook ? 'Transfer antar buku kas dicatat.' : 'Transaksi dicatat.');
      }
      await loadBookData(settings.activeBookId, settings);
    },
    [loadBookData, notify, settings],
  );

  const saveMultipleTransactions = useCallback(
    async (inputs: Array<Omit<CreateTransactionInput, 'bookId'>>) => {
      if (!settings || inputs.length === 0) return;
      for (const input of inputs) {
        await financeRepository.createTransaction({ ...input, bookId: settings.activeBookId });
      }
      await loadBookData(settings.activeBookId, settings);
      notify(
        inputs.length === 1
          ? 'Transaksi dicatat.'
          : `${inputs.length} transaksi berhasil dicatat.`,
      );
    },
    [loadBookData, notify, settings],
  );

  const deleteTransactionWithUndo = useCallback(
    async (id: string) => {
      if (!settings) return;
      await financeRepository.softDeleteTransaction(id);
      await loadBookData(settings.activeBookId, settings);
      notify('Transaksi dihapus.', id);
    },
    [loadBookData, notify, settings],
  );

  const performUndoDelete = useCallback(async () => {
    if (!undoState?.transactionId || !settings) return;
    const txId = undoState.transactionId;
    const mode = undoState.mode ?? 'restore';
    dismissUndo();
    if (mode === 'delete') {
      await financeRepository.softDeleteTransaction(txId);
      await loadBookData(settings.activeBookId, settings);
      notify('Catatan preset dibatalkan.');
      return;
    }
    await financeRepository.restoreTransaction(txId);
    await loadBookData(settings.activeBookId, settings);
    notify('Transaksi dikembalikan.');
  }, [dismissUndo, loadBookData, notify, settings, undoState?.mode, undoState?.transactionId]);

  const createWallet = useCallback(
    async (input: Omit<CreateWalletInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.createWallet({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify(`Dompet "${input.name}" ditambahkan.`);
    },
    [loadBookData, notify, settings],
  );

  const updateWallet = useCallback(
    async (
      id: string,
      patch: Partial<
        Pick<
          Wallet,
          'name' | 'type' | 'color' | 'icon' | 'provider' | 'lastFour' | 'customLogoDataUrl' | 'goldGrams' | 'goldPurity' | 'initialBalance' | 'isArchived'
        >
      >,
    ) => {
      if (!settings) return;
      await financeRepository.updateWallet(id, patch);
      await loadBookData(settings.activeBookId, settings);
      notify(patch.isArchived ? 'Dompet diarsipkan.' : patch.isArchived === false ? 'Dompet diaktifkan.' : 'Dompet diperbarui.');
    },
    [loadBookData, notify, settings],
  );

  const deleteWallet = useCallback(
    async (id: string) => {
      if (!settings) return;
      await financeRepository.deleteWallet(id);
      await loadBookData(settings.activeBookId, settings);
      notify('Dompet dihapus permanen.');
    },
    [loadBookData, notify, settings],
  );

  const createCategory = useCallback(
    async (input: Omit<CreateCategoryInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.createCategory({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify(`Kategori "${input.name}" ditambahkan.`);
    },
    [loadBookData, notify, settings],
  );

  const updateCategory = useCallback(
    async (id: string, patch: Partial<Pick<Category, 'name' | 'icon' | 'color' | 'isArchived'>>) => {
      if (!settings) return;
      await financeRepository.updateCategory(id, patch);
      await loadBookData(settings.activeBookId, settings);
    },
    [loadBookData, settings],
  );

  const upsertBudget = useCallback(
    async (input: Omit<UpsertBudgetInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.upsertBudget({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify('Anggaran disimpan.');
    },
    [loadBookData, notify, settings],
  );

  const deleteBudget = useCallback(
    async (id: string) => {
      if (!settings) return;
      await financeRepository.deleteBudget(id);
      await loadBookData(settings.activeBookId, settings);
      notify('Anggaran dihapus.');
    },
    [loadBookData, notify, settings],
  );

  const createRecurringRule = useCallback(
    async (input: Omit<CreateRecurringRuleInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.createRecurringRule({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify('Jadwal rutin disimpan.');
    },
    [loadBookData, notify, settings],
  );

  const toggleRecurringRule = useCallback(
    async (id: string, isActive: boolean) => {
      if (!settings) return;
      await financeRepository.updateRecurringRule(id, { isActive });
      await loadBookData(settings.activeBookId, settings);
    },
    [loadBookData, settings],
  );

  const deleteRecurringRule = useCallback(
    async (id: string) => {
      if (!settings) return;
      await financeRepository.deleteRecurringRule(id);
      await loadBookData(settings.activeBookId, settings);
      notify('Jadwal rutin dihapus.');
    },
    [loadBookData, notify, settings],
  );

  const confirmReminder = useCallback(
    async (ruleId: string) => {
      if (!settings) return;
      await financeRepository.confirmRecurringReminder(ruleId, todayIsoLocal(), currentTimeLocal());
      await loadBookData(settings.activeBookId, settings);
      notify('Tagihan rutin dicatat.');
    },
    [loadBookData, notify, settings],
  );

  const createGoal = useCallback(
    async (input: Omit<CreateGoalInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.createGoal({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify(`Target "${input.name}" dibuat.`);
    },
    [loadBookData, notify, settings],
  );

  const adjustGoal = useCallback(
    async (goalId: string, delta: number, syncWalletId: string | null) => {
      if (!settings) return;
      await financeRepository.adjustGoalBalance(goalId, delta, syncWalletId);
      await loadBookData(settings.activeBookId, settings);
      notify(delta > 0 ? 'Setoran target dicatat.' : 'Penarikan target dicatat.');
    },
    [loadBookData, notify, settings],
  );

  const createDebt = useCallback(
    async (input: Omit<CreateDebtInput, 'bookId'>) => {
      if (!settings) return;
      await financeRepository.createDebt({ ...input, bookId: settings.activeBookId });
      await loadBookData(settings.activeBookId, settings);
      notify('Catatan utang/piutang disimpan.');
    },
    [loadBookData, notify, settings],
  );

  const recordDebtPayment = useCallback(
    async (input: Omit<RecordDebtPaymentInput, 'date' | 'time'>) => {
      if (!settings) return;
      await financeRepository.recordDebtPayment({
        ...input,
        date: todayIsoLocal(),
        time: currentTimeLocal(),
      });
      await loadBookData(settings.activeBookId, settings);
      notify('Pembayaran cicilan dicatat.');
    },
    [loadBookData, notify, settings],
  );

  const autoBackupSupported = isAutoBackupFolderSupported();

  const applyAutoBackupConfig = useCallback((next: AutoBackupConfig) => {
    autoBackupConfigRef.current = next;
    setAutoBackupConfig(next);
  }, []);

  const refreshAutoBackupStatus = useCallback(async () => {
    const hydrated = await hydrateAutoBackupConfig();
    applyAutoBackupConfig(hydrated);
  }, [applyAutoBackupConfig]);

  const runAutoBackupWrite = useCallback(
    async (showFeedback: boolean): Promise<boolean> => {
      const cfg = autoBackupConfigRef.current;
      if (!cfg.hasFolderAccess) {
        if (showFeedback) notify('Pilih folder tujuan backup terlebih dahulu.');
        return false;
      }
      if (autoBackupInFlightRef.current) return false;
      autoBackupInFlightRef.current = true;
      autoBackupDirtyRef.current = false;
      try {
        const payload = await financeRepository.exportBackup();
        const res = await executeAutoBackupWrite(payload, autoBackupConfigRef.current);
        applyAutoBackupConfig(res.config);
        if (res.ok) {
          const refreshedSettings = await financeRepository.getSettings();
          setSettings(refreshedSettings);
          if (showFeedback) {
            notify(`Cadangan otomatis tersimpan ke ${res.config.folderLabel || 'folder pilihan'}.`);
          }
          return true;
        }
        if (showFeedback && res.error) {
          notify(res.error);
        }
        return false;
      } catch (err) {
        if (showFeedback) {
          notify(err instanceof Error ? err.message : 'Gagal menjalankan backup otomatis.');
        }
        return false;
      } finally {
        autoBackupInFlightRef.current = false;
      }
    },
    [applyAutoBackupConfig, notify],
  );

  const pickAutoBackupFolder = useCallback(async (): Promise<boolean> => {
    const res = await pickAutoBackupFolderService(autoBackupConfigRef.current);
    applyAutoBackupConfig(res.config);
    if (!res.ok) {
      if (!res.cancelled && res.error) notify(res.error);
      return false;
    }
    notify(`Folder backup diatur: ${res.config.folderLabel || 'Folder pilihan'}.`);
    await runAutoBackupWrite(false);
    return true;
  }, [applyAutoBackupConfig, notify, runAutoBackupWrite]);

  const toggleAutoBackupEnabled = useCallback(
    async (enabled: boolean) => {
      const current = autoBackupConfigRef.current;
      if (enabled && !current.hasFolderAccess) {
        await pickAutoBackupFolder();
        return;
      }
      const next = await writeAutoBackupConfig({ ...current, enabled });
      applyAutoBackupConfig(next);
      notify(enabled ? 'Backup otomatis JSON diaktifkan.' : 'Backup otomatis JSON dimatikan.');
      if (enabled && next.hasFolderAccess) {
        await runAutoBackupWrite(false);
      }
    },
    [applyAutoBackupConfig, notify, pickAutoBackupFolder, runAutoBackupWrite],
  );

  const setAutoBackupKeepDays = useCallback(
    async (days: number) => {
      const next = await writeAutoBackupConfig({ ...autoBackupConfigRef.current, keepDays: days });
      applyAutoBackupConfig(next);
      notify(`Rotasi backup harian diatur ke ${next.keepDays} hari.`);
    },
    [applyAutoBackupConfig, notify],
  );

  const triggerAutoBackupNow = useCallback(async () => {
    return runAutoBackupWrite(true);
  }, [runAutoBackupWrite]);

  const loadAutoBackupForRestore = useCallback(async () => {
    return readLatestAutoBackupPayload();
  }, []);

  const disconnectAutoBackup = useCallback(async () => {
    if (autoBackupTimerRef.current !== null) {
      window.clearTimeout(autoBackupTimerRef.current);
      autoBackupTimerRef.current = null;
    }
    autoBackupDirtyRef.current = false;
    const next = await disconnectAutoBackupFolder(autoBackupConfigRef.current);
    applyAutoBackupConfig(next);
    notify('Tautan folder backup otomatis diputuskan.');
  }, [applyAutoBackupConfig, notify]);

  // Hydrate native SAF / local auto-backup folder status on mount
  useEffect(() => {
    void refreshAutoBackupStatus();
  }, [refreshAutoBackupStatus]);

  // Debounced automatic JSON backup whenever financial state changes
  useEffect(() => {
    if (loading) return;
    if (!autoBackupHydratedRef.current) {
      autoBackupHydratedRef.current = true;
      const cfg = autoBackupConfigRef.current;
      if (cfg.enabled && cfg.hasFolderAccess && cfg.lastDailyDate !== todayIsoLocal()) {
        autoBackupTimerRef.current = window.setTimeout(() => {
          autoBackupTimerRef.current = null;
          void runAutoBackupWrite(false);
        }, 2500);
      }
      return;
    }
    if (autoBackupSkipNextRef.current) {
      autoBackupSkipNextRef.current = false;
      return;
    }
    const cfg = autoBackupConfigRef.current;
    if (!cfg.enabled || !cfg.hasFolderAccess) return;

    autoBackupDirtyRef.current = true;
    if (autoBackupTimerRef.current !== null) {
      window.clearTimeout(autoBackupTimerRef.current);
    }
    autoBackupTimerRef.current = window.setTimeout(() => {
      autoBackupTimerRef.current = null;
      void runAutoBackupWrite(false);
    }, 4000);
  }, [
    allSpendingPlans,
    allWallets,
    books,
    budgets,
    categories,
    debts,
    goals,
    loading,
    recurringRules,
    runAutoBackupWrite,
    settings?.homeDashboard,
    transactions,
  ]);

  // Flush pending auto-backup immediately when app goes to background
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && autoBackupDirtyRef.current) {
        const cfg = autoBackupConfigRef.current;
        if (cfg.enabled && cfg.hasFolderAccess) {
          if (autoBackupTimerRef.current !== null) {
            window.clearTimeout(autoBackupTimerRef.current);
            autoBackupTimerRef.current = null;
          }
          void runAutoBackupWrite(false);
        }
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      if (autoBackupTimerRef.current !== null) {
        window.clearTimeout(autoBackupTimerRef.current);
      }
    };
  }, [runAutoBackupWrite]);

  const exportBackupPayload = useCallback(async () => {
    const payload = await financeRepository.exportBackup();
    const updated = await financeRepository.getSettings();
    setSettings(updated);
    return payload;
  }, []);

  const restoreBackupPayload = useCallback(
    async (payload: BackupPayloadV1) => {
      autoBackupSkipNextRef.current = true;
      await financeRepository.restoreBackup(payload);
      await refreshAll();
      notify('Data cadangan berhasil dipulihkan.');
    },
    [notify, refreshAll],
  );

  const value = useMemo<TaksaContextValue>(
    () => ({
      loading,
      switchingBook,
      error,
      settings,
      books,
      activeBook,
      wallets,
      allWallets,
      allBooksWallets,
      categories,
      transactions,
      budgets,
      recurringRules,
      dueReminders,
      goals,
      debts,
      selectedMonth,
      setSelectedMonth,
      activeTab,
      setActiveTab,
      quickAddOpen,
      quickAddMode,
      quickAddInitialTab,
      quickAddAutoVoice,
      editingTransaction,
      openQuickAdd,
      consumeQuickAddAutoVoice,
      closeQuickAdd,
      pendingCaptures,
      pendingReviewOpen,
      setPendingReviewOpen,
      receiptScanOpen,
      setReceiptScanOpen,
      quickPresets,
      presetsSheetOpen,
      setPresetsSheetOpen,
      createQuickPreset,
      deleteQuickPreset,
      executeQuickPreset,
      spendingPlans,
      createSpendingPlan,
      updateSpendingPlan,
      deleteSpendingPlan,
      addSpendingPlanItems,
      updateSpendingPlanItem,
      deleteSpendingPlanItem,
      executeSpendingPlanItem,
      reopenSpendingPlanItem,
      stageFromNotificationText,
      updatePendingCapture,
      confirmPendingCapture,
      confirmAllPendingCaptures,
      dismissPendingCapture,
      historyPrefill,
      openHistoryFiltered,
      clearHistoryPrefill,
      bookSwitcherOpen,
      setBookSwitcherOpen,
      homeDashboard,
      updateHomeDashboard,
      resetHomeDashboard,
      dashboardEditorOpen,
      setDashboardEditorOpen,
      isLocked,
      unlockApp: () => setIsLocked(false),
      undoState,
      dismissUndo,
      performUndoDelete,
      notify,
      refreshAll,
      switchBook,
      createBook,
      updateBook,
      deleteBook,
      setTheme,
      togglePrivacyBlur,
      completeOnboarding,
      updateSecuritySettings,
      saveTransaction,
      saveMultipleTransactions,
      deleteTransactionWithUndo,
      createWallet,
      updateWallet,
      deleteWallet,
      createCategory,
      updateCategory,
      upsertBudget,
      deleteBudget,
      createRecurringRule,
      toggleRecurringRule,
      deleteRecurringRule,
      confirmReminder,
      createGoal,
      adjustGoal,
      createDebt,
      recordDebtPayment,
      exportBackupPayload,
      restoreBackupPayload,
      autoBackupConfig,
      autoBackupSupported,
      pickAutoBackupFolder,
      toggleAutoBackupEnabled,
      setAutoBackupKeepDays,
      triggerAutoBackupNow,
      loadAutoBackupForRestore,
      disconnectAutoBackup,
      refreshAutoBackupStatus,
    }),
    [
      loading,
      switchingBook,
      error,
      settings,
      books,
      activeBook,
      wallets,
      allWallets,
      allBooksWallets,
      categories,
      transactions,
      budgets,
      recurringRules,
      dueReminders,
      goals,
      debts,
      selectedMonth,
      activeTab,
      quickAddOpen,
      quickAddMode,
      quickAddInitialTab,
      quickAddAutoVoice,
      editingTransaction,
      openQuickAdd,
      consumeQuickAddAutoVoice,
      closeQuickAdd,
      pendingCaptures,
      pendingReviewOpen,
      receiptScanOpen,
      quickPresets,
      presetsSheetOpen,
      createQuickPreset,
      deleteQuickPreset,
      executeQuickPreset,
      spendingPlans,
      createSpendingPlan,
      updateSpendingPlan,
      deleteSpendingPlan,
      addSpendingPlanItems,
      updateSpendingPlanItem,
      deleteSpendingPlanItem,
      executeSpendingPlanItem,
      reopenSpendingPlanItem,
      stageFromNotificationText,
      updatePendingCapture,
      confirmPendingCapture,
      confirmAllPendingCaptures,
      dismissPendingCapture,
      historyPrefill,
      openHistoryFiltered,
      clearHistoryPrefill,
      bookSwitcherOpen,
      homeDashboard,
      updateHomeDashboard,
      resetHomeDashboard,
      dashboardEditorOpen,
      isLocked,
      undoState,
      dismissUndo,
      performUndoDelete,
      notify,
      refreshAll,
      switchBook,
      createBook,
      updateBook,
      deleteBook,
      setTheme,
      togglePrivacyBlur,
      completeOnboarding,
      updateSecuritySettings,
      saveTransaction,
      saveMultipleTransactions,
      deleteTransactionWithUndo,
      createWallet,
      updateWallet,
      deleteWallet,
      createCategory,
      updateCategory,
      upsertBudget,
      deleteBudget,
      createRecurringRule,
      toggleRecurringRule,
      deleteRecurringRule,
      confirmReminder,
      createGoal,
      adjustGoal,
      createDebt,
      recordDebtPayment,
      exportBackupPayload,
      restoreBackupPayload,
      autoBackupConfig,
      autoBackupSupported,
      pickAutoBackupFolder,
      toggleAutoBackupEnabled,
      setAutoBackupKeepDays,
      triggerAutoBackupNow,
      loadAutoBackupForRestore,
      disconnectAutoBackup,
      refreshAutoBackupStatus,
    ],
  );

  return <TaksaContext.Provider value={value}>{children}</TaksaContext.Provider>;
}

export function useTaksa(): TaksaContextValue {
  const ctx = useContext(TaksaContext);
  if (!ctx) {
    throw new Error('useTaksa harus dipanggil di dalam TaksaProvider.');
  }
  return ctx;
}
